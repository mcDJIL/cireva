-- T09. All provider I/O happens outside transactions. No QR, points or acceptance.
alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check
  check (operation in ('claim_upload','evidence_read','claim_identify','review_read','review_decision'));

create or replace function private.consume_claim_request_slot(p_operation text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare quota integer; duration interval; count_used integer;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'AUTH_REQUIRED'; end if;
  if p_operation in ('claim_upload','claim_identify') and private.is_consumer() then
    quota := 10; duration := interval '10 minutes';
  elsif p_operation = 'evidence_read' then quota := 60; duration := interval '1 minute';
  elsif p_operation in ('review_read','review_decision') and
    public.has_staff_role(array['REVIEWER','ADMIN']::public.staff_role[]) then
    quota := case when p_operation = 'review_read' then 60 else 30 end;
    duration := case when p_operation = 'review_read' then interval '1 minute' else interval '10 minutes' end;
  else raise exception using errcode = '42501', message = 'FORBIDDEN'; end if;
  insert into private.claim_request_limits as limits(actor_id,operation,window_start,attempts)
  values (auth.uid(),p_operation,clock_timestamp(),1)
  on conflict(actor_id,operation) do update set
    attempts = case when limits.window_start <= clock_timestamp() - duration then 1 else limits.attempts + 1 end,
    window_start = case when limits.window_start <= clock_timestamp() - duration then clock_timestamp() else limits.window_start end
  returning attempts into count_used;
  return count_used <= quota;
end;
$$;

create table private.claim_identification_leases (
  claim_id uuid primary key references public.claims(id) on delete restrict,
  lease_id uuid not null,
  version integer not null,
  expires_at timestamptz not null
);
alter table private.claim_identification_leases enable row level security;
revoke all on private.claim_identification_leases from public, anon, authenticated, service_role;

create function private.recognition_receipt(p_claim_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('claim_id',c.id,'status',c.status,
    'candidates',coalesce((select jsonb_agg(jsonb_build_object(
      'product_id',p.id,'name',p.name,'material_category',p.material_category,'confidence',null) order by candidate.ordinality)
      from jsonb_array_elements(v.candidates) with ordinality as candidate(value,ordinality)
      join public.products p on p.id::text = candidate.value->>'product_id'), '[]'::jsonb),
    'source',v.source,'model_version',v.model_version,'reasons',coalesce(v.reasons,'[]'::jsonb))
  from public.claims c left join lateral (
    select * from public.vision_results where claim_id = c.id order by created_at desc,id desc limit 1
  ) v on true where c.id = p_claim_id;
$$;

create function private.begin_claim_identification(p_claim_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare claim public.claims; lease uuid := gen_random_uuid();
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_consumer() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_claim_request_slot('claim_identify') then
    raise exception using errcode='P0001',message='RATE_LIMITED'; end if;
  select * into claim from public.claims where id = p_claim_id and consumer_id = auth.uid() for update;
  if not found then raise exception using errcode='P0002',message='NOT_FOUND'; end if;
  if claim.status <> 'SCANNED' then
    return jsonb_build_object('result',private.recognition_receipt(claim.id)); end if;
  if exists (select 1 from private.claim_identification_leases where claim_id = claim.id and expires_at > clock_timestamp())
    then raise exception using errcode='P0001',message='IDENTIFICATION_IN_PROGRESS'; end if;
  insert into private.claim_identification_leases(claim_id,lease_id,version,expires_at)
    values (claim.id,lease,claim.version,clock_timestamp()+interval '60 seconds')
    on conflict (claim_id) do update set lease_id=excluded.lease_id,version=excluded.version,expires_at=excluded.expires_at;
  return jsonb_build_object('lease_id',lease,'version',claim.version);
end;
$$;

create function private.record_vision_result(
  p_claim_id uuid,p_consumer_id uuid,p_lease_id uuid,p_expected_version integer,p_result jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare claim public.claims; candidates jsonb; reasons jsonb;
  decision public.vision_decision; source public.vision_source; model text; valid_count integer;
begin
  -- EXECUTE is service_role-only. Actor is checked against the owner's active lease.
  select * into claim from public.claims where id=p_claim_id and consumer_id=p_consumer_id for update;
  if not found then raise exception using errcode='P0002',message='NOT_FOUND'; end if;
  if claim.status <> 'SCANNED' then return private.recognition_receipt(claim.id); end if;
  if claim.version <> p_expected_version or not exists (
    select 1 from private.claim_identification_leases where claim_id=claim.id and lease_id=p_lease_id
      and version=p_expected_version and expires_at>clock_timestamp()
  ) then raise exception using errcode='P0001',message='VERSION_CONFLICT'; end if;

  decision := (p_result->>'decision')::public.vision_decision;
  source := (p_result->>'source')::public.vision_source;
  model := p_result->>'model_version';
  candidates := p_result->'candidates'; reasons := p_result->'reasons';
  if decision is null or decision not in ('SUGGEST','REVIEW') or source is null
    or candidates is null or jsonb_typeof(candidates)<>'array' or jsonb_array_length(candidates)>3
    or reasons is null or jsonb_typeof(reasons)<>'array' or jsonb_array_length(reasons)>10
    or char_length(model)>200
  then raise exception using errcode='22023',message='VALIDATION_ERROR'; end if;

  -- Revalidate eligibility at commit, not just the catalog fetched before I/O.
  perform p.id from public.products p join public.organizations o on o.id=p.brand_id
    where p.id::text in (select value->>'product_id' from jsonb_array_elements(candidates))
    order by p.id for share of p,o;
  select count(distinct p.id) into valid_count from public.products p join public.organizations o on o.id=p.brand_id
    where p.id::text in (select value->>'product_id' from jsonb_array_elements(candidates)) and p.eligible and o.active and o.type='BRAND';
  if valid_count <> jsonb_array_length(candidates) or (decision='SUGGEST' and valid_count=0) then
    decision := 'REVIEW'; candidates := '[]'; reasons := '["vision_candidate_ineligible"]';
  end if;
  -- Persist only catalog IDs, never model-supplied scores, prose, prices or PII.
  select coalesce(jsonb_agg(jsonb_build_object('product_id',value->>'product_id') order by ordinality),'[]')
    into candidates from jsonb_array_elements(candidates) with ordinality;
  insert into public.vision_results(claim_id,source,decision,model_version,candidates,confidence,reasons,created_at)
    values (claim.id,source,decision,model,candidates,null,reasons,clock_timestamp());
  update public.claims set status=case when decision='SUGGEST' then 'AWAITING_CONFIRMATION'::public.claim_status
    else 'REVIEW_REQUIRED'::public.claim_status end where id=claim.id;
  delete from private.claim_identification_leases where claim_id=claim.id;
  return private.recognition_receipt(claim.id);
end;
$$;

create function private.review_claim(p_claim_id uuid,p_decision text,p_product_id uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare claim public.claims; candidates jsonb := '[]';
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['REVIEWER','ADMIN']::public.staff_role[]) then
    raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_claim_request_slot('review_decision') then
    raise exception using errcode='P0001',message='RATE_LIMITED'; end if;
  if p_decision is null or p_decision not in ('APPROVE','REJECT') or p_reason is null or char_length(btrim(p_reason)) not between 1 and 240
    or (p_decision='APPROVE' and p_product_id is null) or (p_decision='REJECT' and p_product_id is not null)
  then raise exception using errcode='22023',message='VALIDATION_ERROR'; end if;
  select * into claim from public.claims where id=p_claim_id for update;
  if not found then raise exception using errcode='P0002',message='NOT_FOUND'; end if;
  if claim.status<>'REVIEW_REQUIRED' then raise exception using errcode='P0001',message='INVALID_STATE'; end if;
  if p_decision='APPROVE' then
    perform p.id from public.products p join public.organizations o on o.id=p.brand_id
      where p.id=p_product_id and p.eligible and o.active and o.type='BRAND' for share of p,o;
    if not found then raise exception using errcode='22023',message='INVALID_CANDIDATE'; end if;
    candidates := jsonb_build_array(jsonb_build_object('product_id',p_product_id));
  end if;
  insert into public.vision_results(claim_id,source,decision,candidates,confidence,reasons,reviewed_by,created_at)
    values (claim.id,'MANUAL_REVIEW',p_decision::public.vision_decision,candidates,null,
      jsonb_build_array(btrim(p_reason)),auth.uid(),clock_timestamp());
  update public.claims set status=case when p_decision='APPROVE' then 'AWAITING_CONFIRMATION'::public.claim_status
    else 'REJECTED'::public.claim_status end where id=claim.id;
  return private.recognition_receipt(claim.id);
end;
$$;

create function public.begin_claim_identification(p_claim_id uuid) returns jsonb
language sql security invoker set search_path='' as $$ select private.begin_claim_identification(p_claim_id); $$;
create function public.record_vision_result(p_claim_id uuid,p_consumer_id uuid,p_lease_id uuid,p_expected_version integer,p_result jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.record_vision_result(p_claim_id,p_consumer_id,p_lease_id,p_expected_version,p_result); $$;
create function public.review_claim(p_claim_id uuid,p_decision text,p_product_id uuid,p_reason text) returns jsonb
language sql security invoker set search_path='' as $$ select private.review_claim(p_claim_id,p_decision,p_product_id,p_reason); $$;

revoke all on function private.recognition_receipt(uuid),private.begin_claim_identification(uuid),
  private.record_vision_result(uuid,uuid,uuid,integer,jsonb),private.review_claim(uuid,text,uuid,text),
  public.begin_claim_identification(uuid),public.record_vision_result(uuid,uuid,uuid,integer,jsonb),public.review_claim(uuid,text,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function private.begin_claim_identification(uuid),public.begin_claim_identification(uuid),
  private.review_claim(uuid,text,uuid,text),public.review_claim(uuid,text,uuid,text) to authenticated;
grant execute on function private.record_vision_result(uuid,uuid,uuid,integer,jsonb),
  public.record_vision_result(uuid,uuid,uuid,integer,jsonb) to service_role;
