-- T15: one-brand/material batches, private processor evidence and exact settlement.
create type public.batch_status as enum ('OPEN','IN_TRANSIT','RECEIVED','RECOVERED','PARTIALLY_RECOVERED','NOT_RECOVERED');
create type public.recovery_event_type as enum ('RECEIPT','OUTCOME');
create table public.batches (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.organizations(id) on delete restrict,
  partner_id uuid not null references public.organizations(id) on delete restrict,
  processor_id uuid not null references public.organizations(id) on delete restrict,
  material_category public.material_category not null,
  status public.batch_status not null default 'OPEN',
  dispatched_at timestamptz,received_at timestamptz,closed_at timestamptz,
  is_demo boolean not null default true check(is_demo),
  created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
  check(status='OPEN' or dispatched_at is not null),
  check(status in ('OPEN','IN_TRANSIT') or received_at is not null),
  check(status in ('OPEN','IN_TRANSIT','RECEIVED') or closed_at is not null),
  check(received_at is null or received_at>=dispatched_at),check(closed_at is null or closed_at>=received_at)
);
create index batches_brand_status_idx on public.batches(brand_id,status);
create index batches_processor_status_idx on public.batches(processor_id,status);
create index batches_partner_created_idx on public.batches(partner_id,created_at desc,id desc);
create table public.batch_items (
  batch_id uuid not null references public.batches(id) on delete restrict,
  claim_id uuid not null unique references public.claims(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),primary key(batch_id,claim_id)
);
create table public.recovery_evidence (
  id uuid primary key default gen_random_uuid(),batch_id uuid not null references public.batches(id) on delete restrict,
  processor_user_id uuid not null references public.profiles(id) on delete restrict,
  private_path text not null unique,sha256 text not null check(sha256~'^[0-9a-f]{64}$'),
  created_at timestamptz not null default clock_timestamp()
);
create table public.recovery_events (
  id uuid primary key default gen_random_uuid(),batch_id uuid not null references public.batches(id) on delete restrict,
  processor_user_id uuid not null references public.profiles(id) on delete restrict,
  event_type public.recovery_event_type not null,
  received_weight_g integer,recovered_weight_g integer,residual_weight_g integer,
  evidence_id uuid not null references public.recovery_evidence(id) on delete restrict,
  evidence_path text not null,reason text check(reason is null or char_length(btrim(reason)) between 1 and 240),
  recorded_at timestamptz not null default clock_timestamp(),unique(batch_id,event_type),
  check((event_type='RECEIPT' and received_weight_g is not null and received_weight_g>0 and recovered_weight_g is null and residual_weight_g is null)
    or(event_type='OUTCOME' and received_weight_g is null and recovered_weight_g is not null and recovered_weight_g>=0 and residual_weight_g is not null and residual_weight_g>=0))
);
create index recovery_evidence_batch_idx on public.recovery_evidence(batch_id);
alter table public.batches enable row level security;
alter table public.batch_items enable row level security;
alter table public.recovery_evidence enable row level security;
alter table public.recovery_events enable row level security;
revoke all on public.batches,public.batch_items,public.recovery_evidence,public.recovery_events from public,anon,authenticated,service_role;
create trigger batch_items_append_only before update or delete on public.batch_items for each row execute function private.transaction_history_append_only();
create trigger recovery_evidence_append_only before update or delete on public.recovery_evidence for each row execute function private.transaction_history_append_only();
create trigger recovery_events_append_only before update or delete on public.recovery_events for each row execute function private.transaction_history_append_only();
create function private.guard_batch() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then raise exception using errcode='23514',message='BATCH_HISTORY_IMMUTABLE'; end if;
  if (new.id,new.brand_id,new.partner_id,new.processor_id,new.material_category,new.created_at,new.is_demo)
    is distinct from(old.id,old.brand_id,old.partner_id,old.processor_id,old.material_category,old.created_at,old.is_demo)
    or(old.dispatched_at is not null and new.dispatched_at is distinct from old.dispatched_at)
    or(old.received_at is not null and new.received_at is distinct from old.received_at)
    or(old.closed_at is not null and new.closed_at is distinct from old.closed_at)
  then raise exception using errcode='23514',message='BATCH_IDENTITY_IMMUTABLE'; end if;
  if new.status<>old.status and not((old.status='OPEN' and new.status='IN_TRANSIT')
    or(old.status='IN_TRANSIT' and new.status='RECEIVED')
    or(old.status='RECEIVED' and new.status in ('RECOVERED','PARTIALLY_RECOVERED','NOT_RECOVERED')))
  then raise exception using errcode='23514',message='INVALID_STATE'; end if;
  new.updated_at:=clock_timestamp();return new;
end; $$;
create trigger batches_guard before update or delete on public.batches for each row execute function private.guard_batch();
create function private.is_processor() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.memberships m join public.organizations o on o.id=m.org_id
    where m.user_id=auth.uid() and m.role='PROCESSOR' and o.type='PROCESSOR' and o.active);
$$;
create function private.processor_controls_batch(p_batch_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.batches b where b.id=p_batch_id
    and public.is_org_member(b.processor_id,array['PROCESSOR']::public.membership_role[]));
$$;
create function private.partner_controls_claims(p_ids uuid[],p_partner uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  perform c.id from public.claims c join public.collection_points p on p.id=c.point_id
    join public.point_assignments a on a.point_id=p.id and a.user_id=auth.uid()
    join public.memberships m on m.org_id=p.partner_id and m.user_id=auth.uid() and m.role='PARTNER'
    join public.organizations o on o.id=m.org_id and o.active and o.type='PARTNER'
    where c.id=any(p_ids) and p.partner_id=p_partner order by c.id for share of p,a,m,o;
  get diagnostics n=row_count;return n=cardinality(p_ids) and n>0;
end; $$;

alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check check(operation in
  ('claim_upload','evidence_read','claim_identify','review_read','review_decision','claim_confirm','token_reissue','partner_lookup','partner_verify','batch_command','batch_read','recovery_upload'));
create function private.consume_batch_slot(p_operation text) returns boolean language plpgsql security definer set search_path='' as $$
declare maximum integer; period interval; n integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not(private.is_partner() or private.is_processor()) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if p_operation='batch_command' then maximum:=30;period:=interval '1 minute';
  elsif p_operation='batch_read' then maximum:=60;period:=interval '1 minute';
  elsif p_operation='recovery_upload' and private.is_processor() then maximum:=10;period:=interval '10 minutes';
  else raise exception using errcode='22023',message='VALIDATION_ERROR'; end if;
  insert into private.claim_request_limits as q(actor_id,operation,window_start,attempts) values(auth.uid(),p_operation,clock_timestamp(),1)
  on conflict(actor_id,operation) do update set
    attempts=case when q.window_start<=clock_timestamp()-period then 1 else q.attempts+1 end,
    window_start=case when q.window_start<=clock_timestamp()-period then clock_timestamp() else q.window_start end returning attempts into n;
  return n<=maximum;
end; $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('recovery-evidence','recovery-evidence',false,5242880,array['image/webp']);
create function private.can_read_recovery_object(p_path text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.recovery_evidence e where e.private_path=p_path and private.processor_controls_batch(e.batch_id));
$$;
create policy recovery_evidence_objects_read on storage.objects for select to authenticated using
  (bucket_id='recovery-evidence' and private.can_read_recovery_object(name));
grant select(id,batch_id,private_path) on public.recovery_evidence to authenticated;
create policy recovery_evidence_metadata_read on public.recovery_evidence for select to authenticated using(private.processor_controls_batch(batch_id));
create function private.register_recovery_evidence(p_batch_id uuid,p_private_path text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare batch public.batches; evidence uuid;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_processor() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  select * into batch from public.batches where id=p_batch_id for update;
  if not found or not private.processor_controls_batch(p_batch_id) then return jsonb_build_object('error','NOT_FOUND'); end if;
  if batch.status not in ('IN_TRANSIT','RECEIVED') then return jsonb_build_object('error','INVALID_STATE'); end if;
  if(select count(*) from public.recovery_evidence where batch_id=p_batch_id)>=100 then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_private_path is null or p_private_path !~ ('^'||p_batch_id::text||'/[0-9a-f-]{36}/[0-9a-f]{64}\.webp$')
    or not exists(select 1 from storage.objects where bucket_id='recovery-evidence' and name=p_private_path
      and metadata->>'mimetype'='image/webp' and (metadata->>'size')::bigint between 1 and 5242880)
  then return jsonb_build_object('error','INVALID_IMAGE'); end if;
  insert into public.recovery_evidence(batch_id,processor_user_id,private_path,sha256)
    values(p_batch_id,auth.uid(),p_private_path,split_part(split_part(p_private_path,'/',3),'.',1)) returning id into evidence;
  return jsonb_build_object('data',jsonb_build_object('id',evidence,'batch_id',p_batch_id,'is_demo',true));
end; $$;

create function private.batch_command(p_operation text,p_batch_id uuid,p_payload jsonb,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare batch public.batches; previous public.idempotency_requests; ids uuid[]; n integer; valid integer;
  digest text; role_org uuid; brand uuid; material public.material_category; processor uuid; collected bigint;
  evidence public.recovery_evidence; receipt_event public.recovery_events; received integer; recovered integer; residual integer; reason text;
  final_status public.batch_status; item_status public.claim_status; plan jsonb:='[]'; row record;
  earned bigint; total_earned bigint:=0; unearned bigint; total_unearned bigint:=0; response jsonb; event_id uuid; moment timestamptz;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if (p_operation in ('create_batch','dispatch_batch') and not private.is_partner())
    or(p_operation in ('receive_batch','record_outcome') and not private.is_processor())
    or p_operation not in ('create_batch','dispatch_batch','receive_batch','record_outcome') or p_operation is null
  then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_command') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$' or p_payload is null or jsonb_typeof(p_payload)<>'object'
    then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  digest:=encode(sha256(convert_to(jsonb_build_object('batch_id',p_batch_id,'payload',p_payload)::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||p_operation||':'||p_key,0));
  select * into previous from public.idempotency_requests where actor_id=auth.uid() and operation=p_operation and key=p_key;
  if found then
    if previous.request_hash<>digest then return jsonb_build_object('error','IDEMPOTENCY_CONFLICT'); end if;
    p_batch_id:=(previous.response->>'batch_id')::uuid;
  end if;
  if p_operation='create_batch' and previous.actor_id is null then
    if jsonb_typeof(p_payload->'claim_ids') is distinct from 'array' or jsonb_array_length(p_payload->'claim_ids') not between 1 and 100
      or p_payload->>'processor_id' is null then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
    select array_agg(value::uuid order by value::uuid),count(distinct value::uuid) into ids,n from jsonb_array_elements_text(p_payload->'claim_ids');
    if n<>cardinality(ids) then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
    perform id from public.claims where id=any(ids) order by id for update;
    get diagnostics valid=row_count;if valid<>n then return jsonb_build_object('error','NOT_FOUND'); end if;
    select p.partner_id into role_org from public.claims c join public.collection_points p on p.id=c.point_id where c.id=ids[1];
    if not private.partner_controls_claims(ids,role_org) then return jsonb_build_object('error','NOT_FOUND'); end if;
    select ca.brand_id,v.material_confirmed into brand,material from public.claims c
      join public.verifications v on v.claim_id=c.id and v.result='ACCEPTED'
      join public.campaign_rates r on r.id=c.campaign_rate_id join public.campaigns ca on ca.id=r.campaign_id where c.id=ids[1];
    select count(*),sum(v.measured_weight_g)::bigint into valid,collected from public.claims c
      join public.verifications v on v.claim_id=c.id and v.result='ACCEPTED'
      join public.campaign_rates r on r.id=c.campaign_rate_id join public.campaigns ca on ca.id=r.campaign_id
      join public.ledger_entries fee on fee.claim_id=c.id and fee.event_type='PARTNER_FEE_EARNED' and fee.event_key='claim:'||c.id||':partner'
      where c.id=any(ids) and c.status='COLLECTED' and ca.brand_id=brand and v.material_confirmed=material and fee.beneficiary_org_id=role_org;
    if valid<>n or exists(select 1 from public.batch_items where claim_id=any(ids)) then return jsonb_build_object('error','BATCH_CONFLICT'); end if;
    processor:=(p_payload->>'processor_id')::uuid;
    perform id from public.organizations where id=processor and type='PROCESSOR' and active for share;
    if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
    p_batch_id:=gen_random_uuid();
  else
    select * into batch from public.batches where id=p_batch_id for update;
    if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
    select array_agg(claim_id order by claim_id) into ids from public.batch_items where batch_id=batch.id;
    if coalesce(cardinality(ids),0) not between 1 and 100 then return jsonb_build_object('error','INVALID_STATE'); end if;
    perform id from public.claims where id=any(ids) order by id for update;
    if p_operation in ('create_batch','dispatch_batch') then
      if not private.partner_controls_claims(ids,batch.partner_id) then return jsonb_build_object('error','NOT_FOUND'); end if;
      role_org:=batch.partner_id;
    else
      perform m.user_id from public.memberships m join public.organizations o on o.id=m.org_id and o.active and o.type='PROCESSOR'
        where m.user_id=auth.uid() and m.org_id=batch.processor_id and m.role='PROCESSOR' for share of m,o;
      if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
      role_org:=batch.processor_id;
    end if;
    if previous.actor_id is not null then return jsonb_build_object('data',previous.response); end if;
    if (p_operation='dispatch_batch' and batch.status<>'OPEN') or(p_operation='receive_batch' and batch.status<>'IN_TRANSIT')
      or(p_operation='record_outcome' and batch.status<>'RECEIVED') then return jsonb_build_object('error','INVALID_STATE'); end if;
    if exists(select 1 from public.claims where id=any(ids) and status<>case when p_operation='dispatch_batch' then 'COLLECTED'::public.claim_status
      when p_operation='receive_batch' then 'IN_TRANSIT'::public.claim_status else 'RECEIVED_BY_PROCESSOR'::public.claim_status end)
    then return jsonb_build_object('error','INVALID_STATE'); end if;
    select sum(v.measured_weight_g)::bigint into collected from public.batch_items bi join public.verifications v on v.claim_id=bi.claim_id where bi.batch_id=batch.id;
    n:=cardinality(ids);
  end if;
  if p_operation in ('receive_batch','record_outcome') then
    reason:=nullif(btrim(p_payload->>'reason'),'');
    if char_length(reason)>240 then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
    select * into evidence from public.recovery_evidence where id=(p_payload->>'evidence_id')::uuid and batch_id=p_batch_id;
    if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
    if p_operation='receive_batch' then
      received:=(p_payload->>'received_weight_g')::integer;
      if received is null or received<=0 or(received<>collected and reason is null) then return jsonb_build_object('error','MASS_CONSTRAINT'); end if;
    else
      select * into receipt_event from public.recovery_events where batch_id=p_batch_id and event_type='RECEIPT';
      if not found then return jsonb_build_object('error','INVALID_STATE'); end if;
      received:=receipt_event.received_weight_g;
      recovered:=(p_payload->>'recovered_weight_g')::integer;residual:=(p_payload->>'residual_weight_g')::integer;
      if recovered is null or residual is null or recovered<0 or residual<0 or recovered::bigint+residual>received
        or(recovered::bigint+residual<received and reason is null) then return jsonb_build_object('error','MASS_CONSTRAINT'); end if;
      final_status:=case when recovered=0 then 'NOT_RECOVERED'::public.batch_status when recovered=received then 'RECOVERED'::public.batch_status else 'PARTIALLY_RECOVERED'::public.batch_status end;
      item_status:=case when received<>collected then 'PROCESSING_COMPLETED'::public.claim_status when recovered=0 then 'NOT_RECOVERED'::public.claim_status
        when recovered=received then 'RECOVERED'::public.claim_status else 'PROCESSING_COMPLETED'::public.claim_status end;
      -- Batch -> sorted claims -> sorted campaigns. No external I/O while locked.
      perform ca.id from public.campaigns ca where ca.id in (select (c.rate_snapshot->>'campaign_id')::uuid from public.claims c where c.id=any(ids)) order by ca.id for update;
      for row in select c.id,c.rate_snapshot,le.id as reserve_id,le.campaign_id,le.amount_rp,le.direction,ca.brand_id
        from public.claims c join public.ledger_entries le on le.claim_id=c.id and le.event_key='claim:'||c.id||':processor_reserve' and le.event_type='PROCESSOR_FEE_RESERVED'
        join public.campaigns ca on ca.id=le.campaign_id where c.id=any(ids) order by c.id loop
        if row.direction<>'CREDIT' or row.brand_id<>batch.brand_id or row.campaign_id::text is distinct from row.rate_snapshot->>'campaign_id'
          or row.amount_rp::text is distinct from row.rate_snapshot->>'processor_fee_rp' or row.amount_rp>2147483647
          or(select count(*) from public.ledger_entries where claim_id=row.id and event_type='PROCESSOR_FEE_RESERVED')<>1
        then return jsonb_build_object('error','INVALID_STATE'); end if;
        -- Both factors are <= INT_MAX, so the bigint product cannot overflow.
        earned:=(row.amount_rp*recovered::bigint)/received;unearned:=row.amount_rp-earned;
        total_earned:=total_earned+earned;total_unearned:=total_unearned+unearned;
        plan:=plan||jsonb_build_array(jsonb_build_object('claim_id',row.id,'campaign_id',row.campaign_id,'reserve_id',row.reserve_id,'reserved',row.amount_rp,'earned',earned,'unearned',unearned));
      end loop;
      if jsonb_array_length(plan)<>n then return jsonb_build_object('error','INVALID_STATE'); end if;
      if exists(select 1 from (select (value->>'campaign_id')::uuid id,sum((value->>'unearned')::bigint) release from jsonb_array_elements(plan) group by 1) q
        join public.campaigns c on c.id=q.id where c.committed_rp<q.release) then return jsonb_build_object('error','INVALID_STATE'); end if;
    end if;
  end if;
  moment:=clock_timestamp();
  begin
    if p_operation='create_batch' then
      insert into public.batches(id,brand_id,partner_id,processor_id,material_category) values(p_batch_id,brand,role_org,processor,material);
      insert into public.batch_items(batch_id,claim_id) select p_batch_id,id from unnest(ids) id;
      response:=jsonb_build_object('batch_id',p_batch_id,'status','OPEN','item_count',n,'collected_weight_g',collected,'is_demo',true);
    elsif p_operation='dispatch_batch' then
      update public.claims set status='IN_TRANSIT' where id=any(ids);
      update public.batches set status='IN_TRANSIT',dispatched_at=moment where id=p_batch_id;
      response:=jsonb_build_object('batch_id',p_batch_id,'status','IN_TRANSIT','item_count',n,'collected_weight_g',collected,'is_demo',true);
    elsif p_operation='receive_batch' then
      insert into public.recovery_events(batch_id,processor_user_id,event_type,received_weight_g,evidence_id,evidence_path,reason,recorded_at)
        values(p_batch_id,auth.uid(),'RECEIPT',received,evidence.id,evidence.private_path,reason,moment) returning id into event_id;
      update public.claims set status='RECEIVED_BY_PROCESSOR' where id=any(ids);
      update public.batches set status='RECEIVED',received_at=moment where id=p_batch_id;
      response:=jsonb_build_object('batch_id',p_batch_id,'status','RECEIVED','collected_weight_g',collected,'received_weight_g',received,'is_demo',true);
    else
      insert into public.recovery_events(batch_id,processor_user_id,event_type,recovered_weight_g,residual_weight_g,evidence_id,evidence_path,reason,recorded_at)
        values(p_batch_id,auth.uid(),'OUTCOME',recovered,residual,evidence.id,evidence.private_path,reason,moment) returning id into event_id;
      for row in select value from jsonb_array_elements(plan) loop
        insert into public.ledger_entries(claim_id,campaign_id,beneficiary_org_id,event_type,amount_rp,direction,reversal_of,event_key,idempotency_key) values
          ((row.value->>'claim_id')::uuid,(row.value->>'campaign_id')::uuid,null,'PROCESSOR_RESERVE_RELEASE',(row.value->>'reserved')::bigint,'DEBIT',(row.value->>'reserve_id')::uuid,'claim:'||(row.value->>'claim_id')||':release',p_key),
          ((row.value->>'claim_id')::uuid,(row.value->>'campaign_id')::uuid,batch.processor_id,'PROCESSOR_FEE_EARNED',(row.value->>'earned')::bigint,'CREDIT',null,'claim:'||(row.value->>'claim_id')||':processor_earned',p_key);
      end loop;
      update public.campaigns c set committed_rp=c.committed_rp-q.release,version=c.version+1
        from(select (value->>'campaign_id')::uuid id,sum((value->>'unearned')::bigint) release from jsonb_array_elements(plan) group by 1) q where c.id=q.id;
      update public.claims set status=item_status where id=any(ids);
      update public.batches set status=final_status,closed_at=moment where id=p_batch_id;
      response:=jsonb_build_object('batch_id',p_batch_id,'status',final_status,'received_weight_g',received,'recovered_weight_g',recovered,'residual_weight_g',residual,
        'processor_earned_rp',total_earned,'processor_unearned_released_rp',total_unearned,'is_demo',true);
    end if;
    insert into public.audit_events(entity_type,entity_id,actor_id,actor_org_id,action,old_status,new_status,metadata)
      values('batch',p_batch_id,auth.uid(),role_org,p_operation,batch.status::text,response->>'status',jsonb_build_object('item_count',n,'event_id',event_id));
    insert into public.idempotency_requests(actor_id,operation,key,request_hash,response) values(auth.uid(),p_operation,p_key,digest,response);
  exception when unique_violation then return jsonb_build_object('error','BATCH_CONFLICT'); end;
  return jsonb_build_object('data',response);
end; $$;

create function private.get_batch(p_batch_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.batches; result jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_processor() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  select * into b from public.batches where id=p_batch_id;
  if not found or not private.processor_controls_batch(p_batch_id) then return jsonb_build_object('error','NOT_FOUND'); end if;
  select jsonb_build_object('batch_id',b.id,'status',b.status,'brand_id',b.brand_id,'partner_id',b.partner_id,'processor_id',b.processor_id,
    'material_category',b.material_category,'created_at',b.created_at,'is_demo',true,
    'collected_weight_g',coalesce(sum(v.measured_weight_g),0),'items',coalesce(jsonb_agg(jsonb_build_object(
      'claim_id',c.id,'sku',p.sku,'status',c.status,'measured_weight_g',v.measured_weight_g) order by c.id),'[]')) into result
    from public.batch_items bi join public.claims c on c.id=bi.claim_id join public.verifications v on v.claim_id=c.id
    join public.products p on p.id=c.product_id where bi.batch_id=b.id;
  result:=result||jsonb_build_object('events',coalesce((select jsonb_agg(jsonb_build_object('id',id,'event_type',event_type,
    'received_weight_g',received_weight_g,'recovered_weight_g',recovered_weight_g,'residual_weight_g',residual_weight_g,
    'evidence_id',evidence_id,'recorded_at',recorded_at) order by recorded_at,id) from public.recovery_events where batch_id=b.id),'[]'));
  return jsonb_build_object('data',result);
end; $$;
create function private.list_batches(p_role text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if p_role is null or p_role not in ('PARTNER','PROCESSOR') or(p_role='PARTNER' and not private.is_partner())
    or(p_role='PROCESSOR' and not private.is_processor()) then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or((p_before_id is null)<>(p_before_created_at is null))
    then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.batch_id desc),'[]') into rows from (
    select b.id batch_id,b.status,b.brand_id,b.partner_id,b.processor_id,b.material_category,b.created_at,b.is_demo,
      (select coalesce(sum(v.measured_weight_g),0) from public.batch_items bi join public.verifications v on v.claim_id=bi.claim_id where bi.batch_id=b.id) collected_weight_g,
      (select count(*) from public.batch_items where batch_id=b.id) item_count
    from public.batches b where public.is_org_member(case when p_role='PARTNER' then b.partner_id else b.processor_id end,array[p_role::public.membership_role])
      and(p_before_id is null or(b.created_at,b.id)<(p_before_created_at,p_before_id)) order by b.created_at desc,b.id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;

create function public.create_batch(p_claim_ids uuid[],p_processor_id uuid,p_idempotency_key text) returns jsonb language sql security invoker set search_path='' as $$
  select private.batch_command('create_batch',null,jsonb_build_object('claim_ids',(select jsonb_agg(id order by id) from unnest(p_claim_ids) id),'processor_id',p_processor_id),p_idempotency_key);
$$;
create function public.dispatch_batch(p_batch_id uuid,p_idempotency_key text) returns jsonb language sql security invoker set search_path='' as $$
  select private.batch_command('dispatch_batch',p_batch_id,'{}',p_idempotency_key);
$$;
create function public.receive_batch(p_batch_id uuid,p_received_weight_g integer,p_evidence_id uuid,p_reason text,p_idempotency_key text) returns jsonb language sql security invoker set search_path='' as $$
  select private.batch_command('receive_batch',p_batch_id,jsonb_build_object('received_weight_g',p_received_weight_g,'evidence_id',p_evidence_id,'reason',nullif(btrim(p_reason),'')),p_idempotency_key);
$$;
create function public.record_outcome(p_batch_id uuid,p_recovered_weight_g integer,p_residual_weight_g integer,p_evidence_id uuid,p_reason text,p_idempotency_key text) returns jsonb language sql security invoker set search_path='' as $$
  select private.batch_command('record_outcome',p_batch_id,jsonb_build_object('recovered_weight_g',p_recovered_weight_g,'residual_weight_g',p_residual_weight_g,'evidence_id',p_evidence_id,'reason',nullif(btrim(p_reason),'')),p_idempotency_key);
$$;
create function public.get_batch(p_batch_id uuid) returns jsonb language sql security invoker set search_path='' as $$select private.get_batch(p_batch_id);$$;
create function public.list_batches(p_role text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid) returns jsonb language sql security invoker set search_path='' as $$select private.list_batches(p_role,p_limit,p_before_created_at,p_before_id);$$;
create function public.consume_batch_request_slot(p_operation text) returns boolean language sql security invoker set search_path='' as $$select private.consume_batch_slot(p_operation);$$;
create function public.register_recovery_evidence(p_batch_id uuid,p_private_path text) returns jsonb language sql security invoker set search_path='' as $$select private.register_recovery_evidence(p_batch_id,p_private_path);$$;

revoke all on function private.guard_batch(),private.is_processor(),private.processor_controls_batch(uuid),private.partner_controls_claims(uuid[],uuid),
  private.consume_batch_slot(text),private.can_read_recovery_object(text),private.register_recovery_evidence(uuid,text),private.batch_command(text,uuid,jsonb,text),
  private.get_batch(uuid),private.list_batches(text,integer,timestamptz,uuid),public.create_batch(uuid[],uuid,text),public.dispatch_batch(uuid,text),
  public.receive_batch(uuid,integer,uuid,text,text),public.record_outcome(uuid,integer,integer,uuid,text,text),public.get_batch(uuid),
  public.list_batches(text,integer,timestamptz,uuid),public.consume_batch_request_slot(text),public.register_recovery_evidence(uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function private.processor_controls_batch(uuid),private.can_read_recovery_object(text),private.consume_batch_slot(text),
  private.register_recovery_evidence(uuid,text),private.batch_command(text,uuid,jsonb,text),private.get_batch(uuid),private.list_batches(text,integer,timestamptz,uuid),
  public.create_batch(uuid[],uuid,text),public.dispatch_batch(uuid,text),public.receive_batch(uuid,integer,uuid,text,text),
  public.record_outcome(uuid,integer,integer,uuid,text,text),public.get_batch(uuid),public.list_batches(text,integer,timestamptz,uuid),
  public.consume_batch_request_slot(text),public.register_recovery_evidence(uuid,text) to authenticated;
