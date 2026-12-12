-- T17 backend: no grants on raw claims, verification or recovery history.
create index verifications_accepted_period_idx on public.verifications(verified_at,claim_id) where result='ACCEPTED';
alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check check(operation in
 ('claim_upload','evidence_read','claim_identify','review_read','review_decision','claim_confirm','token_reissue','partner_lookup','partner_verify','batch_command','batch_read','recovery_upload','brand_read'));

create function private.brand_scope() returns uuid[] language plpgsql stable security definer set search_path='' as $$
declare ids uuid[];
begin
 if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
 select array_agg(m.org_id order by m.org_id) into ids from public.memberships m join public.organizations o on o.id=m.org_id
 where m.user_id=auth.uid() and m.role='BRAND' and o.type='BRAND' and o.active;
 if ids is null then raise exception using errcode='42501',message='FORBIDDEN'; end if;
 return ids;
end; $$;
create function private.consume_brand_slot() returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 perform private.brand_scope();
 insert into private.claim_request_limits as q(actor_id,operation,window_start,attempts) values(auth.uid(),'brand_read',clock_timestamp(),1)
 on conflict(actor_id,operation) do update set
 attempts=case when q.window_start<=clock_timestamp()-interval '1 minute' then 1 else q.attempts+1 end,
 window_start=case when q.window_start<=clock_timestamp()-interval '1 minute' then clock_timestamp() else q.window_start end returning attempts into n;
 return n<=60;
end; $$;

create function private.valid_brand_period(p_from timestamptz,p_to timestamptz) returns boolean language sql immutable set search_path='' as $$
 select coalesce(isfinite(p_from) and isfinite(p_to) and p_from<p_to and p_to-p_from<=interval '366 days'
 and (p_from at time zone 'Asia/Jakarta')::time='00:00:00'::time
 and (p_to at time zone 'Asia/Jakarta')::time='00:00:00'::time,false);
$$;
-- Frozen rate binds brand/product; accepted verification binds mass/material/time.
create function private.brand_collections(p_brands uuid[],p_from timestamptz,p_to timestamptz,p_product uuid,p_material public.material_category,p_point uuid)
returns table(claim_id uuid,brand_id uuid,product_id uuid,point_id uuid,material public.material_category,grams integer,accepted_at timestamptz,status public.claim_status)
language sql stable set search_path='' as $$
 select c.id,r.brand_id,c.product_id,c.point_id,v.material_confirmed,v.measured_weight_g,v.verified_at,c.status
 from public.claims c join public.verifications v on v.claim_id=c.id and v.result='ACCEPTED'
 join public.campaign_rates cr on cr.id=c.campaign_rate_id join public.campaigns r on r.id=cr.campaign_id
 where r.brand_id=any(p_brands) and (p_from is null or v.verified_at>=p_from) and (p_to is null or v.verified_at<p_to)
 and (p_product is null or c.product_id=p_product) and (p_material is null or v.material_confirmed=p_material) and (p_point is null or c.point_id=p_point);
$$;
create function private.brand_batch_summary(p_id uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('batch_id',b.id,'brand_id',b.brand_id,'partner_id',b.partner_id,'processor_id',b.processor_id,
 'material_category',b.material_category,'status',b.status,'created_at',b.created_at,'dispatched_at',b.dispatched_at,'received_at',b.received_at,'closed_at',b.closed_at,
 'item_count',i.n,'collected_weight_g',i.grams,'received_weight_g',r.received_weight_g,'recovered_weight_g',o.recovered_weight_g,'residual_weight_g',o.residual_weight_g,
 'receipt_difference_g',r.received_weight_g-i.grams,'unaccounted_weight_g',r.received_weight_g-o.recovered_weight_g-o.residual_weight_g,
 'first_collected_at',i.first_at,'last_collected_at',i.last_at,'is_demo',true)
 from public.batches b cross join lateral(select count(*) n,sum(v.measured_weight_g)::bigint grams,min(v.verified_at) first_at,max(v.verified_at) last_at
 from public.batch_items bi join public.verifications v on v.claim_id=bi.claim_id and v.result='ACCEPTED' where bi.batch_id=b.id)i
 left join public.recovery_events r on r.batch_id=b.id and r.event_type='RECEIPT'
 left join public.recovery_events o on o.batch_id=b.id and o.event_type='OUTCOME' where b.id=p_id;
$$;

create function private.brand_metrics(p_from timestamptz,p_to timestamptz,p_product uuid,p_material public.material_category,p_point uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare brands uuid[]; result jsonb;
begin
 brands:=private.brand_scope();
 if not private.consume_brand_slot() then return jsonb_build_object('error','RATE_LIMITED'); end if;
 if not private.valid_brand_period(p_from,p_to) then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
 with cohort as materialized(select * from private.brand_collections(brands,p_from,p_to,p_product,p_material,p_point)),
 dimensions as materialized(select * from private.brand_collections(brands,null,null,p_product,p_material,p_point)),
 batches as materialized(
 select b.id,count(*) n,count(c.claim_id) matched,count(d.claim_id) dimension_matched,sum(v.measured_weight_g)::bigint grams,
 r.received_weight_g received,o.recovered_weight_g recovered,o.residual_weight_g residual,o.recorded_at outcome_at
 from public.batches b join public.batch_items bi on bi.batch_id=b.id join public.verifications v on v.claim_id=bi.claim_id and v.result='ACCEPTED'
 left join cohort c on c.claim_id=bi.claim_id left join dimensions d on d.claim_id=bi.claim_id
 left join public.recovery_events r on r.batch_id=b.id and r.event_type='RECEIPT'
 left join public.recovery_events o on o.batch_id=b.id and o.event_type='OUTCOME'
 where b.brand_id=any(brands) group by b.id,r.received_weight_g,o.recovered_weight_g,o.residual_weight_g,o.recorded_at),
 collections as(select count(*) units,coalesce(sum(grams),0)::bigint grams from cohort),
 recovery as(select coalesce(sum(recovered) filter(where matched=n),0)::bigint grams,
 coalesce(sum(n) filter(where matched=n and recovered is not null),0)::bigint completed_units,
 count(*) filter(where matched>0 and matched<n) mixed_batches,
 count(*) filter(where matched=n and recovered is not null and received<>grams) discrepancies from batches),
 economics as(select
 coalesce(sum(case when l.direction='DEBIT' then -l.amount_rp else l.amount_rp end) filter(where l.event_type in
 ('CONSUMER_COST_EARNED','PARTNER_FEE_EARNED','PROCESSOR_FEE_RESERVED','PROCESSOR_RESERVE_RELEASE','PROCESSOR_FEE_EARNED','PLATFORM_FEE_EARNED')),0) cost,
 coalesce(sum(l.amount_rp) filter(where l.event_type='PARTNER_FEE_EARNED'),0) partner,
 coalesce(sum(case when l.event_type='PROCESSOR_FEE_RESERVED' then l.amount_rp when l.event_type='PROCESSOR_RESERVE_RELEASE' then -l.amount_rp else 0 end),0) reserved,
 coalesce(sum(l.amount_rp) filter(where l.event_type='PROCESSOR_FEE_EARNED'),0) earned,
 count(distinct l.beneficiary_org_id) filter(where l.event_type='PARTNER_FEE_EARNED') partners
 from cohort c join public.ledger_entries l on l.claim_id=c.claim_id),
 collection_days as(select (accepted_at at time zone 'Asia/Jakarta')::date reporting_date,count(*) units,sum(grams)::bigint grams from cohort group by 1),
 outcome_days as(select (outcome_at at time zone 'Asia/Jakarta')::date reporting_date,count(*) n,sum(received)::bigint received,sum(recovered)::bigint recovered,sum(residual)::bigint residual
 from batches where dimension_matched=n and outcome_at>=p_from and outcome_at<p_to group by 1)
 select jsonb_build_object('scope_brand_ids',to_jsonb(brands),'from',p_from,'to',p_to,'as_of',statement_timestamp(),'is_demo',true,
 'collected_units',c.units,'collected_weight_g',c.grams,'recovered_weight_g',r.grams,'completed_cohort_units',r.completed_units,
 'mixed_cohort_batches',r.mixed_batches,'receipt_discrepancy_batches',r.discrepancies,
 'recovery_rate',case when c.units>0 and r.mixed_batches=0 and r.completed_units=c.units and r.discrepancies=0 then r.grams::numeric/nullif(c.grams,0) else null end,
 'recovery_rate_reason',case when c.units=0 then 'NO_COLLECTIONS' when r.mixed_batches>0 then 'COHORT_MISMATCH' when r.completed_units<>c.units then 'INCOMPLETE_COVERAGE' when r.discrepancies>0 then 'MASS_DISCREPANCY' else null end,
 'return_rate',null,'return_rate_reason','DISTRIBUTION_DATA_UNAVAILABLE','program_cost_rp',e.cost,'partner_compensation_rp',e.partner,
 'processor_reserved_rp',e.reserved,'processor_earned_rp',e.earned,'participating_partner_count',e.partners,
 'collection_series',coalesce((select jsonb_agg(jsonb_build_object('date',reporting_date,'collected_units',units,'collected_weight_g',grams) order by reporting_date) from collection_days),'[]'::jsonb),
 'outcome_period',jsonb_build_object('batch_count',coalesce((select sum(n) from outcome_days),0),'received_weight_g',coalesce((select sum(received) from outcome_days),0),
 'recovered_weight_g',coalesce((select sum(recovered) from outcome_days),0),'residual_weight_g',coalesce((select sum(residual) from outcome_days),0),
 'excluded_mixed_filter_batches',(select count(*) from batches where dimension_matched>0 and dimension_matched<n and outcome_at>=p_from and outcome_at<p_to),
 'series',coalesce((select jsonb_agg(jsonb_build_object('date',reporting_date,'batch_count',n,'received_weight_g',received,'recovered_weight_g',recovered,'residual_weight_g',residual) order by reporting_date) from outcome_days),'[]'::jsonb)))
 into result from collections c cross join recovery r cross join economics e;
 return jsonb_build_object('data',result);
end; $$;

create function private.brand_batches(p_from timestamptz,p_to timestamptz,p_product uuid,p_material public.material_category,p_point uuid,p_status public.batch_status,p_limit integer,p_before timestamptz,p_before_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare brands uuid[]; result jsonb;
begin
 brands:=private.brand_scope();
 if not private.consume_brand_slot() then return jsonb_build_object('error','RATE_LIMITED'); end if;
 if not private.valid_brand_period(p_from,p_to) or p_limit is null or p_limit not between 1 and 100 or (p_before is null)<>(p_before_id is null)
 or (p_before is not null and not isfinite(p_before)) then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
 with cohort as(select * from private.brand_collections(brands,p_from,p_to,p_product,p_material,p_point)),
 matches as(select bi.batch_id,count(*) n from public.batch_items bi join cohort c on c.claim_id=bi.claim_id group by bi.batch_id),
 page as(select b.id,b.created_at,m.n from public.batches b join matches m on m.batch_id=b.id where b.brand_id=any(brands)
 and(p_status is null or b.status=p_status) and(p_before is null or (b.created_at,b.id)<(p_before,p_before_id)) order by b.created_at desc,b.id desc limit p_limit+1)
 select coalesce(jsonb_agg(private.brand_batch_summary(p.id)||jsonb_build_object('matching_cohort_units',p.n,
 'cohort_complete',p.n=(select count(*) from public.batch_items bi where bi.batch_id=p.id)) order by p.created_at desc,p.id desc),'[]'::jsonb) into result from page p;
 return jsonb_build_object('data',result);
end; $$;

create function private.brand_batch(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare brands uuid[]; result jsonb;
begin
 brands:=private.brand_scope();
 if not private.consume_brand_slot() then return jsonb_build_object('error','RATE_LIMITED'); end if;
 if not exists(select 1 from public.batches where id=p_id and brand_id=any(brands)) then return jsonb_build_object('error','NOT_FOUND'); end if;
 select private.brand_batch_summary(p_id)||jsonb_build_object(
 'items',(select coalesce(jsonb_agg(jsonb_build_object('claim_id',c.id,'product_id',c.product_id,'sku',p.sku,'point_id',v.point_id,
 'collection_point',cp.name,'accepted_at',v.verified_at,'material_category',v.material_confirmed,'measured_weight_g',v.measured_weight_g,'status',c.status) order by c.id),'[]'::jsonb)
 from public.batch_items bi join public.claims c on c.id=bi.claim_id join public.verifications v on v.claim_id=c.id and v.result='ACCEPTED'
 join public.products p on p.id=c.product_id join public.collection_points cp on cp.id=v.point_id where bi.batch_id=p_id),
 'events',(select coalesce(jsonb_agg(jsonb_build_object('event_type',event_type,'recorded_at',recorded_at,'received_weight_g',received_weight_g,
 'recovered_weight_g',recovered_weight_g,'residual_weight_g',residual_weight_g,'has_reason',reason is not null) order by recorded_at,id),'[]'::jsonb) from public.recovery_events where batch_id=p_id)) into result;
 return jsonb_build_object('data',result);
end; $$;

create function public.get_brand_metrics(p_from timestamptz,p_to timestamptz,p_product uuid default null,p_material public.material_category default null,p_point uuid default null)
returns jsonb language sql security invoker set search_path='' as $$select private.brand_metrics(p_from,p_to,p_product,p_material,p_point);$$;
create function public.list_brand_batches(p_from timestamptz,p_to timestamptz,p_product uuid default null,p_material public.material_category default null,p_point uuid default null,
p_status public.batch_status default null,p_limit integer default 20,p_before timestamptz default null,p_before_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$select private.brand_batches(p_from,p_to,p_product,p_material,p_point,p_status,p_limit,p_before,p_before_id);$$;
create function public.get_brand_batch(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$select private.brand_batch(p_id);$$;

revoke all on function private.brand_scope(),private.consume_brand_slot(),private.valid_brand_period(timestamptz,timestamptz),
private.brand_collections(uuid[],timestamptz,timestamptz,uuid,public.material_category,uuid),private.brand_batch_summary(uuid),
private.brand_metrics(timestamptz,timestamptz,uuid,public.material_category,uuid),private.brand_batches(timestamptz,timestamptz,uuid,public.material_category,uuid,public.batch_status,integer,timestamptz,uuid),private.brand_batch(uuid),
public.get_brand_metrics(timestamptz,timestamptz,uuid,public.material_category,uuid),public.list_brand_batches(timestamptz,timestamptz,uuid,public.material_category,uuid,public.batch_status,integer,timestamptz,uuid),public.get_brand_batch(uuid)
from public,anon,authenticated,service_role;
grant execute on function private.brand_metrics(timestamptz,timestamptz,uuid,public.material_category,uuid),
private.brand_batches(timestamptz,timestamptz,uuid,public.material_category,uuid,public.batch_status,integer,timestamptz,uuid),private.brand_batch(uuid),
public.get_brand_metrics(timestamptz,timestamptz,uuid,public.material_category,uuid),public.list_brand_batches(timestamptz,timestamptz,uuid,public.material_category,uuid,public.batch_status,integer,timestamptz,uuid),public.get_brand_batch(uuid)
to authenticated;
