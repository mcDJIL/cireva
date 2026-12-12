-- T18: authorized campaign commands and redacted financial reports.
alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check check(operation in
 ('claim_upload','evidence_read','claim_identify','review_read','review_decision','claim_confirm','token_reissue','partner_lookup','partner_verify','batch_command','batch_read','recovery_upload','brand_read','brand_command'));
create function private.consume_brand_command() returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 perform private.brand_scope();
 insert into private.claim_request_limits as q(actor_id,operation,window_start,attempts) values(auth.uid(),'brand_command',clock_timestamp(),1)
 on conflict(actor_id,operation) do update set attempts=case when q.window_start<=clock_timestamp()-interval '1 minute' then 1 else q.attempts+1 end,
 window_start=case when q.window_start<=clock_timestamp()-interval '1 minute' then clock_timestamp() else q.window_start end returning attempts into n;
 return n<=30;
end;$$;
create function private.campaign_command(p_operation text,p_id uuid,p_input jsonb,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare brands uuid[]; campaign public.campaigns; previous public.campaign_rates; receipt jsonb; digest text; prior public.idempotency_requests;
 rate_version integer; product uuid; effective timestamptz; amount bigint; rate_id uuid;
begin
 brands:=private.brand_scope();
 if not private.consume_brand_command() then return jsonb_build_object('error','RATE_LIMITED');end if;
 if p_key is null or p_key!~'^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$' or p_operation not in('CAMPAIGN_RATE_APPENDED','CAMPAIGN_DEMO_FUNDED') then return jsonb_build_object('error','VALIDATION_ERROR');end if;
 digest:=encode(sha256(convert_to(jsonb_build_object('campaign_id',p_id,'input',p_input)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||p_operation||':'||p_key,0));
 select * into campaign from public.campaigns where id=p_id and brand_id=any(brands) for update;
 if not found then return jsonb_build_object('error','NOT_FOUND');end if;
 perform m.org_id from public.memberships m join public.organizations o on o.id=m.org_id where m.user_id=auth.uid() and m.org_id=campaign.brand_id and m.role='BRAND' and o.active and o.type='BRAND' for share of m,o;
 if not found then return jsonb_build_object('error','NOT_FOUND');end if;
 select * into prior from public.idempotency_requests where actor_id=auth.uid() and operation=p_operation and key=p_key;
 if found then
  if prior.request_hash<>digest then return jsonb_build_object('error','IDEMPOTENCY_CONFLICT');end if;
  return jsonb_build_object('data',prior.response);
 end if;
 if campaign.status='CLOSED' then return jsonb_build_object('error','INVALID_STATE');end if;
 if campaign.version=2147483647 then return jsonb_build_object('error','VERSION_CONFLICT');end if;
 if p_operation='CAMPAIGN_DEMO_FUNDED' then
  amount:=(p_input->>'amount_rp')::bigint;
  if amount is null or amount<=0 or amount>2147483647 or campaign.funded_rp::numeric+amount>9007199254740991 then return jsonb_build_object('error','VALIDATION_ERROR');end if;
 else
  product:=(p_input->>'product_id')::uuid; effective:=(p_input->>'effective_at')::timestamptz;
  perform id from public.products where id=product and brand_id=campaign.brand_id and eligible for share;
  if not found then return jsonb_build_object('error','NOT_FOUND');end if;
  if effective is null or not isfinite(effective) or effective<clock_timestamp()
   or exists(select 1 from jsonb_each(p_input) f where f.key in('points_award','consumer_cost_rp','partner_fee_rp','processor_fee_rp','platform_fee_rp') and (f.value='null'::jsonb or (f.value::text)::bigint<0))
   or (p_input->>'expected_version') is null then return jsonb_build_object('error','VALIDATION_ERROR');end if;
  -- Serialize cross-campaign SKU writes as well as each campaign's own versions.
  perform pg_advisory_xact_lock(hashtextextended('brand_rate_product:'||product::text,0));
  if campaign.status='ACTIVE' and exists(select 1 from public.campaign_rates r join public.campaigns c on c.id=r.campaign_id
    where r.product_id=product and c.id<>p_id and c.status='ACTIVE' and tstzrange(r.effective_at,r.ends_at,'[)')&&tstzrange(effective,null,'[)'))
  then return jsonb_build_object('error','RATE_UNAVAILABLE');end if;
  select r.* into previous from public.campaign_rates r where r.campaign_id=p_id and r.product_id=product order by r.version desc limit 1 for update;
  rate_version:=coalesce(previous.version,0);
  if rate_version<>(p_input->>'expected_version')::integer or rate_version=2147483647 then return jsonb_build_object('error','VERSION_CONFLICT');end if;
  if previous.id is not null and (effective<=previous.effective_at or (previous.ends_at is not null and effective<previous.ends_at)) then return jsonb_build_object('error','INVALID_STATE');end if;
  if effective<=clock_timestamp() then return jsonb_build_object('error','VALIDATION_ERROR');end if;
 end if;
 begin
  if p_operation='CAMPAIGN_DEMO_FUNDED' then
   insert into public.ledger_entries(campaign_id,event_type,amount_rp,direction,event_key)
   values(p_id,'DEMO_FUNDING',amount,'CREDIT','funding:'||encode(sha256(convert_to(auth.uid()::text||':'||p_key,'UTF8')),'hex'));
   update public.campaigns c set version=c.version+1 where c.id=p_id;
   select jsonb_build_object('campaign_id',id,'funded_rp',funded_rp,'committed_rp',committed_rp,'available_rp',funded_rp-committed_rp,'version',public.campaigns.version,'is_demo',true) into receipt from public.campaigns where id=p_id;
  else
   if previous.id is not null and previous.ends_at is null then update public.campaign_rates set ends_at=effective where id=previous.id;end if;
   insert into public.campaign_rates(campaign_id,product_id,version,points_award,consumer_cost_rp,partner_fee_rp,processor_fee_rp,platform_fee_rp,effective_at)
   values(p_id,product,rate_version+1,(p_input->>'points_award')::integer,(p_input->>'consumer_cost_rp')::integer,(p_input->>'partner_fee_rp')::integer,(p_input->>'processor_fee_rp')::integer,(p_input->>'platform_fee_rp')::integer,effective) returning id into rate_id;
   update public.campaigns c set version=c.version+1 where c.id=p_id;
   receipt:=jsonb_build_object('campaign_id',p_id,'rate_id',rate_id,'product_id',product,'version',rate_version+1,'effective_at',effective,'is_demo',true);
  end if;
  insert into public.audit_events(entity_type,entity_id,actor_id,actor_org_id,action,metadata)
  values('campaign',p_id,auth.uid(),campaign.brand_id,p_operation,case when rate_id is null then jsonb_build_object('amount_rp',amount) else jsonb_build_object('rate_id',rate_id,'product_id',product,'version',rate_version+1) end);
  insert into public.idempotency_requests(actor_id,operation,key,request_hash,response) values(auth.uid(),p_operation,p_key,digest,receipt);
 exception when unique_violation then return jsonb_build_object('error','DUPLICATE_REQUEST');end;
 return jsonb_build_object('data',receipt);
end;$$;

create function private.brand_finance_read(p_kind text,p_from timestamptz,p_to timestamptz,p_campaign uuid,p_event public.ledger_event_type,p_entity text,p_limit integer,p_before timestamptz,p_before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare brands uuid[]; result jsonb;
begin
 brands:=private.brand_scope();
 if not private.consume_brand_slot() then return jsonb_build_object('error','RATE_LIMITED');end if;
 if p_kind not in('campaigns','rates','ledger','audit') or p_kind is null or p_limit is null or p_limit not between 1 and 100
 or (p_before is null)<>(p_before_id is null) or(p_before is not null and not isfinite(p_before))
 or(p_kind in('ledger','audit') and not private.valid_brand_period(p_from,p_to))
 or(p_entity is not null and p_entity not in('claim','batch','campaign')) then return jsonb_build_object('error','VALIDATION_ERROR');end if;
 if p_campaign is not null and not exists(select 1 from public.campaigns where id=p_campaign and brand_id=any(brands)) then return jsonb_build_object('error','NOT_FOUND');end if;
 if p_kind='campaigns' then
  select coalesce(jsonb_agg(row order by created_at desc,id desc),'[]'::jsonb) into result from(
   select c.id,c.created_at,jsonb_build_object('campaign_id',c.id,'brand_id',c.brand_id,'name',c.name,'status',c.status,'version',c.version,'created_at',c.created_at,
   'funded_rp',c.funded_rp,'committed_rp',c.committed_rp,'available_rp',c.funded_rp-c.committed_rp,'ledger_funding_rp',(select coalesce(sum(l.amount_rp),0) from public.ledger_entries l where l.campaign_id=c.id and l.event_type='DEMO_FUNDING'),'is_demo',true) row
   from public.campaigns c where c.brand_id=any(brands) and(p_before is null or(c.created_at,c.id)<(p_before,p_before_id)) order by c.created_at desc,c.id desc limit p_limit+1)page;
 elsif p_kind='rates' then
  if p_campaign is null then return jsonb_build_object('error','VALIDATION_ERROR');end if;
  select coalesce(jsonb_agg(row order by created_at desc,id desc),'[]'::jsonb) into result from(
   select r.id,r.created_at,to_jsonb(r)||jsonb_build_object('is_demo',true) row from public.campaign_rates r where r.campaign_id=p_campaign
   and(p_before is null or(r.created_at,r.id)<(p_before,p_before_id)) order by r.created_at desc,r.id desc limit p_limit+1)page;
 elsif p_kind='ledger' then
  select coalesce(jsonb_agg(row order by created_at desc,id desc),'[]'::jsonb) into result from(
   select l.id,l.created_at,jsonb_build_object('id',l.id,'campaign_id',l.campaign_id,'claim_id',l.claim_id,'event_type',l.event_type,'amount_points',l.amount_points,'amount_rp',l.amount_rp,
    'direction',l.direction,'reversal_of',l.reversal_of,'beneficiary_org_id',l.beneficiary_org_id,'created_at',l.created_at,'is_demo',true) row
   from public.ledger_entries l join public.campaigns c on c.id=l.campaign_id where c.brand_id=any(brands)
   and l.created_at>=p_from and l.created_at<p_to and(p_campaign is null or c.id=p_campaign) and(p_event is null or l.event_type=p_event)
   and(p_before is null or(l.created_at,l.id)<(p_before,p_before_id)) order by l.created_at desc,l.id desc limit p_limit+1)page;
 else
  select coalesce(jsonb_agg(row order by created_at desc,id desc),'[]'::jsonb) into result from(
   select a.id,a.created_at,jsonb_build_object('id',a.id,'entity_type',a.entity_type,'entity_id',a.entity_id,'action',a.action,'old_status',a.old_status,'new_status',a.new_status,'created_at',a.created_at,
    'metadata',case when a.entity_type='campaign' then jsonb_strip_nulls(jsonb_build_object('rate_id',a.metadata->'rate_id','product_id',a.metadata->'product_id','version',a.metadata->'version','amount_rp',a.metadata->'amount_rp')) else '{}'::jsonb end,'is_demo',true) row
   from public.audit_events a where a.created_at>=p_from and a.created_at<p_to and(p_entity is null or a.entity_type=p_entity)
   and(p_before is null or(a.created_at,a.id)<(p_before,p_before_id)) and(
    (a.entity_type='campaign' and exists(select 1 from public.campaigns c where c.id=a.entity_id and c.brand_id=any(brands) and(p_campaign is null or c.id=p_campaign)))
    or(a.entity_type='claim' and exists(select 1 from public.claims cl join public.campaign_rates r on r.id=cl.campaign_rate_id join public.campaigns c on c.id=r.campaign_id where cl.id=a.entity_id and c.brand_id=any(brands) and(p_campaign is null or c.id=p_campaign)))
    or(a.entity_type='batch' and exists(select 1 from public.batches b where b.id=a.entity_id and b.brand_id=any(brands) and(p_campaign is null or exists(select 1 from public.batch_items bi join public.claims cl on cl.id=bi.claim_id join public.campaign_rates r on r.id=cl.campaign_rate_id where bi.batch_id=b.id and r.campaign_id=p_campaign)))))
   order by a.created_at desc,a.id desc limit p_limit+1)page;
 end if;
 return jsonb_build_object('data',result);
end;$$;

create function private.brand_report(p_from timestamptz,p_to timestamptz,p_product uuid,p_material public.material_category,p_point uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare brands uuid[]; result jsonb;
begin
 brands:=private.brand_scope();
 if not private.consume_brand_slot() then return jsonb_build_object('error','RATE_LIMITED');end if;
 if not private.valid_brand_period(p_from,p_to) then return jsonb_build_object('error','VALIDATION_ERROR');end if;
 with cohort as materialized(select * from private.brand_collections(brands,p_from,p_to,p_product,p_material,p_point)),
 claim_rows as(
 select c.claim_id,jsonb_build_object('claim_id',c.claim_id,'sku',p.sku,'collection_point',cp.name,'accepted_at',c.accepted_at,'material_category',c.material,'measured_weight_g',c.grams,'claim_status',c.status,
 'points_award',e.points,'consumer_cost_rp',e.consumer,'partner_fee_rp',e.partner,'processor_reserved_rp',e.reserved,'processor_earned_rp',e.earned,'platform_fee_rp',e.platform,'is_demo',true) row
 from cohort c join public.products p on p.id=c.product_id join public.collection_points cp on cp.id=c.point_id cross join lateral(
 select coalesce(sum(l.amount_points) filter(where l.event_type='CONSUMER_POINTS_CREDIT'),0) points,
 coalesce(sum(l.amount_rp) filter(where l.event_type='CONSUMER_COST_EARNED'),0) consumer,coalesce(sum(l.amount_rp) filter(where l.event_type='PARTNER_FEE_EARNED'),0) partner,
 coalesce(sum(case when l.event_type='PROCESSOR_FEE_RESERVED' then l.amount_rp when l.event_type='PROCESSOR_RESERVE_RELEASE' then -l.amount_rp else 0 end),0) reserved,
 coalesce(sum(l.amount_rp) filter(where l.event_type='PROCESSOR_FEE_EARNED'),0) earned,coalesce(sum(l.amount_rp) filter(where l.event_type='PLATFORM_FEE_EARNED'),0) platform
 from public.ledger_entries l where l.claim_id=c.claim_id)e order by c.claim_id limit 10001),
 batch_rows as(
 select b.id,jsonb_build_object('batch_id',b.id,'cohort_complete',count(c.claim_id)=count(*),'matching_cohort_units',count(c.claim_id),'is_demo',true,
 'received_weight_g',case when count(c.claim_id)=count(*) then r.received_weight_g end,
 'recovered_weight_g',case when count(c.claim_id)=count(*) then o.recovered_weight_g end,
 'residual_weight_g',case when count(c.claim_id)=count(*) then o.residual_weight_g end) row
 from public.batches b join public.batch_items bi on bi.batch_id=b.id left join cohort c on c.claim_id=bi.claim_id
 left join public.recovery_events r on r.batch_id=b.id and r.event_type='RECEIPT' left join public.recovery_events o on o.batch_id=b.id and o.event_type='OUTCOME'
 where b.brand_id=any(brands) group by b.id,r.received_weight_g,o.recovered_weight_g,o.residual_weight_g having count(c.claim_id)>0 order by b.id limit 10001)
 select jsonb_build_object('claims',coalesce((select jsonb_agg(row order by claim_id) from claim_rows),'[]'::jsonb),
 'batches',coalesce((select jsonb_agg(row order by id) from batch_rows),'[]'::jsonb),'from',p_from,'to',p_to,'as_of',statement_timestamp(),'is_demo',true) into result;
 if jsonb_array_length(result->'claims')+jsonb_array_length(result->'batches')>10000 then return jsonb_build_object('error','REPORT_TOO_LARGE');end if;
 return jsonb_build_object('data',result);
end;$$;

create function public.append_campaign_rate(p_campaign_id uuid,p_product_id uuid,p_expected_version integer,p_points_award integer,p_consumer_cost_rp integer,p_partner_fee_rp integer,p_processor_fee_rp integer,p_platform_fee_rp integer,p_effective_at timestamptz,p_idempotency_key text)
returns jsonb language sql security invoker set search_path='' as $$select private.campaign_command('CAMPAIGN_RATE_APPENDED',p_campaign_id,jsonb_build_object('product_id',p_product_id,'expected_version',p_expected_version,'points_award',p_points_award,'consumer_cost_rp',p_consumer_cost_rp,'partner_fee_rp',p_partner_fee_rp,'processor_fee_rp',p_processor_fee_rp,'platform_fee_rp',p_platform_fee_rp,'effective_at',p_effective_at),p_idempotency_key);$$;
create function public.fund_demo_campaign(p_campaign_id uuid,p_amount_rp bigint,p_idempotency_key text) returns jsonb language sql security invoker set search_path='' as $$select private.campaign_command('CAMPAIGN_DEMO_FUNDED',p_campaign_id,jsonb_build_object('amount_rp',p_amount_rp),p_idempotency_key);$$;
create function public.list_brand_finance(p_kind text,p_from timestamptz default null,p_to timestamptz default null,p_campaign uuid default null,p_event public.ledger_event_type default null,p_entity text default null,p_limit integer default 20,p_before timestamptz default null,p_before_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$select private.brand_finance_read(p_kind,p_from,p_to,p_campaign,p_event,p_entity,p_limit,p_before,p_before_id);$$;
create function public.get_brand_report(p_from timestamptz,p_to timestamptz,p_product uuid default null,p_material public.material_category default null,p_point uuid default null)
returns jsonb language sql security invoker set search_path='' as $$select private.brand_report(p_from,p_to,p_product,p_material,p_point);$$;

revoke all on function private.consume_brand_command(),private.campaign_command(text,uuid,jsonb,text),private.brand_finance_read(text,timestamptz,timestamptz,uuid,public.ledger_event_type,text,integer,timestamptz,uuid),private.brand_report(timestamptz,timestamptz,uuid,public.material_category,uuid),
public.append_campaign_rate(uuid,uuid,integer,integer,integer,integer,integer,integer,timestamptz,text),public.fund_demo_campaign(uuid,bigint,text),public.list_brand_finance(text,timestamptz,timestamptz,uuid,public.ledger_event_type,text,integer,timestamptz,uuid),public.get_brand_report(timestamptz,timestamptz,uuid,public.material_category,uuid)
from public,anon,authenticated,service_role;
grant execute on function private.campaign_command(text,uuid,jsonb,text),private.brand_finance_read(text,timestamptz,timestamptz,uuid,public.ledger_event_type,text,integer,timestamptz,uuid),private.brand_report(timestamptz,timestamptz,uuid,public.material_category,uuid),
public.append_campaign_rate(uuid,uuid,integer,integer,integer,integer,integer,integer,timestamptz,text),public.fund_demo_campaign(uuid,bigint,text),public.list_brand_finance(text,timestamptz,timestamptz,uuid,public.ledger_event_type,text,integer,timestamptz,uuid),public.get_brand_report(timestamptz,timestamptz,uuid,public.material_category,uuid)
to authenticated;
