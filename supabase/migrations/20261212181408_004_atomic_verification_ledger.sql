-- T12: verification, token consumption, five demo obligations, budget, audit
-- and the sanitized idempotency receipt commit as one transaction.
create type public.verification_result as enum ('ACCEPTED','REJECTED');
create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null unique references public.claims(id) on delete restrict,
  partner_user_id uuid not null references public.profiles(id) on delete restrict,
  point_id uuid not null references public.collection_points(id) on delete restrict,
  result public.verification_result not null,
  measured_weight_g integer,
  material_confirmed public.material_category,
  physical_checked boolean not null,
  reason text,
  verified_at timestamptz not null default clock_timestamp(),
  check ((result='ACCEPTED' and measured_weight_g>0 and measured_weight_g is not null
    and material_confirmed is not null and physical_checked and reason is null)
    or (result='REJECTED' and measured_weight_g is null and material_confirmed is null
      and not physical_checked and reason is not null and char_length(btrim(reason)) between 1 and 240))
);
create index verifications_point_verified_idx on public.verifications(point_id,verified_at);
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (char_length(entity_type) between 1 and 64),
  entity_id uuid not null,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  actor_org_id uuid references public.organizations(id) on delete restrict,
  action text not null check (char_length(action) between 1 and 64),
  old_status text,
  new_status text,
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata)='object'),
  created_at timestamptz not null default clock_timestamp()
);
create index audit_events_entity_created_idx on public.audit_events(entity_type,entity_id,created_at);
create table public.idempotency_requests (
  actor_id uuid not null references public.profiles(id) on delete restrict,
  operation text not null check (char_length(operation) between 1 and 64),
  key text not null check (key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$'),
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  response jsonb not null check (jsonb_typeof(response)='object'
    and not (response ?| array['token','qr_payload','token_hash','consumer_id'])),
  created_at timestamptz not null default clock_timestamp(),
  primary key(actor_id,operation,key)
);
alter table public.verifications enable row level security;
alter table public.audit_events enable row level security;
alter table public.idempotency_requests enable row level security;
revoke all on public.verifications,public.audit_events,public.idempotency_requests from public,anon,authenticated,service_role;

create function private.transaction_history_append_only() returns trigger
language plpgsql set search_path='' as $$
begin raise exception using errcode='23514',message='TRANSACTION_HISTORY_APPEND_ONLY'; end;
$$;
create trigger verifications_append_only before update or delete on public.verifications
for each row execute function private.transaction_history_append_only();
create trigger audit_events_append_only before update or delete on public.audit_events
for each row execute function private.transaction_history_append_only();
create trigger idempotency_requests_append_only before update or delete on public.idempotency_requests
for each row execute function private.transaction_history_append_only();

-- Consumer UUIDs now occur in ledger rows. Keep direct brand reads free of
-- those identifiers; T17/T18 reporting must use redacted DTOs/aggregates.
alter policy ledger_entries_select_scoped on public.ledger_entries using (
  beneficiary_user_id=(select auth.uid())
  or public.has_staff_role(array['ADMIN']::public.staff_role[])
  or (beneficiary_user_id is null and (
    public.is_org_member(beneficiary_org_id,array['PARTNER','PROCESSOR']::public.membership_role[])
    or exists (select 1 from public.campaigns c where c.id=ledger_entries.campaign_id
      and public.is_org_member(c.brand_id,array['BRAND']::public.membership_role[]))
  ))
);

alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check
  check (operation in ('claim_upload','evidence_read','claim_identify','review_read','review_decision',
    'claim_confirm','token_reissue','partner_lookup','partner_verify'));
create or replace function private.consume_claim_request_slot(p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare quota integer; duration interval; count_used integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if p_operation in ('claim_upload','claim_identify','claim_confirm','token_reissue') and private.is_consumer() then
    quota:=10; duration:=interval '10 minutes';
  elsif p_operation='evidence_read' then quota:=60; duration:=interval '1 minute';
  elsif p_operation in ('partner_lookup','partner_verify') and private.is_partner() then quota:=60; duration:=interval '1 minute';
  elsif p_operation in ('review_read','review_decision') and public.has_staff_role(array['REVIEWER','ADMIN']::public.staff_role[]) then
    quota:=case when p_operation='review_read' then 60 else 30 end;
    duration:=case when p_operation='review_read' then interval '1 minute' else interval '10 minutes' end;
  else raise exception using errcode='42501',message='FORBIDDEN'; end if;
  insert into private.claim_request_limits as limits(actor_id,operation,window_start,attempts)
  values(auth.uid(),p_operation,clock_timestamp(),1)
  on conflict(actor_id,operation) do update set
    attempts=case when limits.window_start<=clock_timestamp()-duration then 1 else limits.attempts+1 end,
    window_start=case when limits.window_start<=clock_timestamp()-duration then clock_timestamp() else limits.window_start end
  returning attempts into count_used;
  return count_used<=quota;
end;
$$;

create function private.verify_claim(p_claim_id uuid,p_token_hash text,p_result public.verification_result,
  p_weight integer,p_material public.material_category,p_checked boolean,p_reason text,p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare claim public.claims; token public.dropoff_tokens; rate public.campaign_rates; campaign public.campaigns;
  product public.products; partner_org uuid; op text; request_digest text; previous public.idempotency_requests;
  snapshot jsonb; total bigint; verification_id uuid; moment timestamptz; receipt jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_partner() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_claim_request_slot('partner_verify') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$'
    or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_result is null
    or (p_result='ACCEPTED' and (p_weight is null or p_weight<=0 or p_material is null or p_checked is distinct from true or p_reason is not null))
    or (p_result='REJECTED' and (p_weight is not null or p_material is not null or p_checked is distinct from false
      or p_reason is null or char_length(btrim(p_reason)) not between 1 and 240))
  then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  op:=case when p_result='ACCEPTED' then 'accept_claim' else 'reject_claim' end;
  request_digest:=encode(sha256(convert_to(jsonb_build_object('claim_id',p_claim_id,'token_hash',p_token_hash,
    'result',p_result,'measured_weight_g',p_weight,'material_confirmed',p_material,'physical_checked',p_checked,
    'reason',case when p_reason is null then null else btrim(p_reason) end)::text,'UTF8')),'hex');
  -- Same actor/operation/key serializes before resources; then claim -> token -> campaign.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||op||':'||p_key,0));
  select * into previous from public.idempotency_requests where actor_id=auth.uid() and operation=op and key=p_key;
  if found and previous.request_hash<>request_digest then return jsonb_build_object('error','IDEMPOTENCY_CONFLICT'); end if;
  select * into claim from public.claims where id=p_claim_id for update;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  select p.partner_id into partner_org from public.collection_points p
    join public.point_assignments a on a.point_id=p.id and a.user_id=auth.uid()
    join public.memberships m on m.user_id=auth.uid() and m.org_id=p.partner_id and m.role='PARTNER'
    join public.organizations o on o.id=m.org_id
    where p.id=claim.point_id and p.active and o.active and o.type='PARTNER' for share of p,a,m,o;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  -- Replays require current scope, but never re-consume a used/expired token.
  if previous.actor_id is not null then return jsonb_build_object('data',previous.response); end if;
  select * into token from public.dropoff_tokens where token_hash=p_token_hash and claim_id=claim.id for update;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  if token.used_at is not null then return jsonb_build_object('error','TOKEN_USED'); end if;
  if token.revoked_at is not null then return jsonb_build_object('error','TOKEN_REVOKED'); end if;
  if claim.status='EXPIRED' or claim.expires_at<=clock_timestamp() then return jsonb_build_object('error','CLAIM_EXPIRED'); end if;
  if token.expires_at<=clock_timestamp() then return jsonb_build_object('error','TOKEN_EXPIRED'); end if;
  if claim.status<>'READY_FOR_DROPOFF' then return jsonb_build_object('error','INVALID_STATE'); end if;
  select * into rate from public.campaign_rates where id=claim.campaign_rate_id;
  if not found or rate.product_id<>claim.product_id then return jsonb_build_object('error','INVALID_STATE'); end if;
  snapshot:=jsonb_build_object('rate_id',rate.id,'rate_version',rate.version,'campaign_id',rate.campaign_id,
    'product_id',rate.product_id,'points_award',rate.points_award,'consumer_cost_rp',rate.consumer_cost_rp,
    'partner_fee_rp',rate.partner_fee_rp,'processor_fee_rp',rate.processor_fee_rp,'platform_fee_rp',rate.platform_fee_rp);
  if claim.rate_snapshot is distinct from snapshot then return jsonb_build_object('error','INVALID_STATE'); end if;
  if p_result='ACCEPTED' then
    select p.* into product from public.products p join public.organizations o on o.id=p.brand_id
      where p.id=claim.product_id and p.eligible and o.active and o.type='BRAND' for share of p,o;
    if not found then return jsonb_build_object('error','INVALID_CANDIDATE'); end if;
    if product.material_category<>p_material then return jsonb_build_object('error','MATERIAL_MISMATCH'); end if;
  end if;
  select * into campaign from public.campaigns where id=rate.campaign_id for update;
  if not found then return jsonb_build_object('error','INVALID_STATE'); end if;
  total:=rate.consumer_cost_rp::bigint+rate.partner_fee_rp+rate.processor_fee_rp+rate.platform_fee_rp;
  if p_result='ACCEPTED' then
    if campaign.status<>'ACTIVE' or campaign.brand_id<>product.brand_id then return jsonb_build_object('error','RATE_UNAVAILABLE'); end if;
    if campaign.funded_rp-campaign.committed_rp<total then return jsonb_build_object('error','BUDGET_INSUFFICIENT'); end if;
  end if;
  -- Time may pass while campaign/authorization locks are awaited.
  moment:=clock_timestamp();
  if claim.expires_at<=moment then return jsonb_build_object('error','CLAIM_EXPIRED'); end if;
  if token.expires_at<=moment then return jsonb_build_object('error','TOKEN_EXPIRED'); end if;
  begin
    insert into public.verifications(claim_id,partner_user_id,point_id,result,measured_weight_g,material_confirmed,physical_checked,reason,verified_at)
      values(claim.id,auth.uid(),claim.point_id,p_result,p_weight,p_material,p_checked,
        case when p_reason is null then null else btrim(p_reason) end,moment) returning id into verification_id;
    update public.dropoff_tokens set used_at=moment where id=token.id;
    update public.claims set status=case when p_result='ACCEPTED' then 'COLLECTED'::public.claim_status
      else 'REJECTED'::public.claim_status end where id=claim.id;
    if p_result='ACCEPTED' then
      update public.campaigns set committed_rp=committed_rp+total,version=version+1 where id=campaign.id;
      insert into public.ledger_entries(claim_id,campaign_id,beneficiary_user_id,beneficiary_org_id,event_type,amount_points,amount_rp,direction,event_key,idempotency_key)
      values
        (claim.id,campaign.id,claim.consumer_id,null,'CONSUMER_POINTS_CREDIT',rate.points_award,0,'CREDIT','claim:'||claim.id||':points',p_key),
        (claim.id,campaign.id,claim.consumer_id,null,'CONSUMER_COST_EARNED',0,rate.consumer_cost_rp,'CREDIT','claim:'||claim.id||':consumer_cost',p_key),
        (claim.id,campaign.id,null,partner_org,'PARTNER_FEE_EARNED',0,rate.partner_fee_rp,'CREDIT','claim:'||claim.id||':partner',p_key),
        (claim.id,campaign.id,null,null,'PROCESSOR_FEE_RESERVED',0,rate.processor_fee_rp,'CREDIT','claim:'||claim.id||':processor_reserve',p_key),
        (claim.id,campaign.id,null,null,'PLATFORM_FEE_EARNED',0,rate.platform_fee_rp,'CREDIT','claim:'||claim.id||':platform',p_key);
      receipt:=jsonb_build_object('claim_id',claim.id,'status','COLLECTED','verification_id',verification_id,
        'measured_weight_g',p_weight,'points_awarded',rate.points_award,'consumer_cost_rp',rate.consumer_cost_rp,
        'partner_fee_rp',rate.partner_fee_rp,'processor_reserved_rp',rate.processor_fee_rp,'platform_fee_rp',rate.platform_fee_rp,
        'program_commitment_rp',total,'is_demo',true);
    else
      receipt:=jsonb_build_object('claim_id',claim.id,'status','REJECTED','verification_id',verification_id,'is_demo',true);
    end if;
    insert into public.audit_events(entity_type,entity_id,actor_id,actor_org_id,action,old_status,new_status,metadata,created_at)
      values('claim',claim.id,auth.uid(),partner_org,case when p_result='ACCEPTED' then 'CLAIM_ACCEPTED' else 'CLAIM_REJECTED' end,
        claim.status,receipt->>'status',jsonb_build_object('verification_id',verification_id),moment);
    insert into public.idempotency_requests(actor_id,operation,key,request_hash,response,created_at)
      values(auth.uid(),op,p_key,request_digest,receipt,moment);
  exception when unique_violation then return jsonb_build_object('error','DUPLICATE_REQUEST'); end;
  return jsonb_build_object('data',receipt);
end;
$$;

create function public.accept_claim(p_claim_id uuid,p_token_hash text,p_measured_weight_g integer,
  p_material_confirmed public.material_category,p_physical_checked boolean,p_idempotency_key text) returns jsonb
language sql security invoker set search_path='' as $$
  select private.verify_claim(p_claim_id,p_token_hash,'ACCEPTED',p_measured_weight_g,p_material_confirmed,p_physical_checked,null,p_idempotency_key);
$$;
create function public.reject_claim(p_claim_id uuid,p_token_hash text,p_reason text,p_idempotency_key text) returns jsonb
language sql security invoker set search_path='' as $$
  select private.verify_claim(p_claim_id,p_token_hash,'REJECTED',null,null,false,p_reason,p_idempotency_key);
$$;
revoke all on function private.transaction_history_append_only(),
  private.verify_claim(uuid,text,public.verification_result,integer,public.material_category,boolean,text,text),
  public.accept_claim(uuid,text,integer,public.material_category,boolean,text),public.reject_claim(uuid,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function private.verify_claim(uuid,text,public.verification_result,integer,public.material_category,boolean,text,text),
  public.accept_claim(uuid,text,integer,public.material_category,boolean,text),public.reject_claim(uuid,text,text,text) to authenticated;
