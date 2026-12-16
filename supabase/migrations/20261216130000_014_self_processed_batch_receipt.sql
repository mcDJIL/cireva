-- 014 - Self-processed batches skip transit and receipt (unified PARTNER).
--
-- User-approved scope change (ADR-039): a unified PARTNER organization both
-- collects and processes, so a batch created for the partner's own
-- organization lands directly in RECEIVED: no IN_TRANSIT hop, no separate
-- "terima batch" step, and recovery outcome can be recorded immediately.
-- The RECEIPT event is auto-recorded with received_weight_g = collected mass
-- (same organization, nothing physically moved), which keeps the settlement
-- math (earned = floor(reserve x recovered / received)) intact.
--
-- External-processor batches (processor_id <> partner org) keep the full
-- OPEN -> IN_TRANSIT -> RECEIVED lifecycle. Batches remain append-only; the
-- outcome step still requires real recovery evidence and mass constraints.

alter table public.recovery_events alter column evidence_id drop not null;
alter table public.recovery_events alter column evidence_path drop not null;

create or replace function private.batch_command(p_operation text,p_batch_id uuid,p_payload jsonb,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare batch public.batches; previous public.idempotency_requests; ids uuid[]; n integer; valid integer;
  digest text; role_org uuid; brand uuid; material public.material_category; processor uuid; collected bigint;
  evidence public.recovery_evidence; receipt_event public.recovery_events; received integer; recovered integer; residual integer; reason text;
  final_status public.batch_status; item_status public.claim_status; plan jsonb:='[]'; row record;
  earned bigint; total_earned bigint:=0; unearned bigint; total_unearned bigint:=0; response jsonb; event_id uuid; moment timestamptz;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_partner() or p_operation not in ('create_batch','dispatch_batch','receive_batch','record_outcome') or p_operation is null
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
      then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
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
    -- Default to the partner's own organization (unified collection + processing).
    processor:=nullif(p_payload->>'processor_id','')::uuid;
    if processor is null then processor:=role_org; end if;
    perform id from public.organizations where id=processor and type='PARTNER' and active for share;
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
      perform m.user_id from public.memberships m join public.organizations o on o.id=m.org_id and o.active and o.type='PARTNER'
        where m.user_id=auth.uid() and m.org_id=batch.processor_id and m.role='PARTNER' for share of m,o;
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
      perform ca.id from public.campaigns ca where ca.id in (select (c.rate_snapshot->>'campaign_id')::uuid from public.claims c where c.id=any(ids)) order by ca.id for update;
      for row in select c.id,c.rate_snapshot,le.id as reserve_id,le.campaign_id,le.amount_rp,le.direction,ca.brand_id
        from public.claims c join public.ledger_entries le on le.claim_id=c.id and le.event_key='claim:'||c.id||':processor_reserve' and le.event_type='PROCESSOR_FEE_RESERVED'
        join public.campaigns ca on ca.id=le.campaign_id where c.id=any(ids) order by c.id loop
        if row.direction<>'CREDIT' or row.brand_id<>batch.brand_id or row.campaign_id::text is distinct from row.rate_snapshot->>'campaign_id'
          or row.amount_rp::text is distinct from row.rate_snapshot->>'processor_fee_rp' or row.amount_rp>2147483647
          or(select count(*) from public.ledger_entries where claim_id=row.id and event_type='PROCESSOR_FEE_RESERVED')<>1
        then return jsonb_build_object('error','INVALID_STATE'); end if;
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
    if p_operation='create_batch' and processor=role_org then
      -- Self-processed unified batch: created directly as RECEIVED. The receipt
      -- event records collected mass with no evidence photo (same organization;
      -- outcome still requires real recovery evidence).
      insert into public.batches(id,brand_id,partner_id,processor_id,material_category,status,dispatched_at,received_at)
        values(p_batch_id,brand,role_org,processor,material,'RECEIVED',moment,moment);
      insert into public.batch_items(batch_id,claim_id) select p_batch_id,id from unnest(ids) id;
      insert into public.recovery_events(batch_id,processor_user_id,event_type,received_weight_g,evidence_id,evidence_path,reason,recorded_at)
        values(p_batch_id,auth.uid(),'RECEIPT',collected,null,null,null,moment) returning id into event_id;
      update public.claims set status='RECEIVED_BY_PROCESSOR' where id=any(ids);
      response:=jsonb_build_object('batch_id',p_batch_id,'status','RECEIVED','collected_weight_g',collected,'received_weight_g',collected,'is_demo',true);
    elsif p_operation='create_batch' then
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

revoke all on function private.batch_command(text,uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function private.batch_command(text,uuid,jsonb,text) to authenticated;
