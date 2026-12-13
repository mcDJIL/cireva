-- 008 — Consolidate MVP authorization into four roles: CONSUMER, BRAND, PARTNER, ADMIN.
--
-- PROCESSOR organizations/memberships become PARTNER; REVIEWER staff becomes ADMIN.
-- Postgres cannot drop enum values, so the enum types are recreated: dependent
-- policies/views/functions are dropped, role columns are temporarily converted to
-- text, data is merged, the legacy types are dropped, four-role types are created,
-- columns are converted back, and every dependent object is recreated.
--
-- Invariants preserved:
-- * Tenant isolation: is_org_member still scopes every read to the actor's own
--   organization(s); batches keep distinct partner_id (collection) and
--   processor_id (processing) organizations with per-batch membership checks.
-- * Claim review stays gated to internal ADMIN staff on the REVIEW_REQUIRED queue.
-- * Physical verification, recovery evidence, mass constraints, settlement math,
--   append-only ledger/audit and idempotency semantics are unchanged.

-- 1) Drop policies that reference the enum types.
drop policy if exists claims_owner_or_review_queue on public.claims;
drop policy if exists collection_points_select_partner_scope on public.collection_points;
drop policy if exists collection_points_select_public on public.collection_points;
drop policy if exists ledger_entries_select_scoped on public.ledger_entries;
drop policy if exists memberships_select_own_or_admin on public.memberships;
drop policy if exists organizations_select_member_or_admin on public.organizations;
drop policy if exists point_assignments_select_own_or_partner on public.point_assignments;
drop policy if exists products_select_brand_scope on public.products;
drop policy if exists products_select_catalog on public.products;
drop policy if exists campaigns_select_brand_scope on public.campaigns;
drop policy if exists campaign_rates_select_brand_scope on public.campaign_rates;
drop policy if exists staff_roles_select_own_or_admin on public.staff_roles;

-- 2) Drop objects whose signatures/expressions reference the enum types.
drop view if exists public.catalog_products;
drop function if exists public.is_org_member(uuid, public.membership_role[]);
drop function if exists public.has_staff_role(public.staff_role[]);
drop function if exists public.is_active_org(uuid, public.org_type);

-- 3) Move role columns off the enum types, then merge data. Organizations are
-- converted first because the membership trigger requires role = org type.
alter table public.organizations alter column type type text using type::text;
alter table public.memberships alter column role type text using role::text;
alter table public.staff_roles alter column role type text using role::text;

update public.organizations set type = 'PARTNER', updated_at = clock_timestamp() where type = 'PROCESSOR';
update public.memberships set role = 'PARTNER' where role = 'PROCESSOR';
delete from public.staff_roles reviewer using public.staff_roles admin
  where reviewer.user_id = admin.user_id and reviewer.role = 'REVIEWER' and admin.role = 'ADMIN';
update public.staff_roles set role = 'ADMIN' where role = 'REVIEWER';

-- 4) Recreate the enum types with four-role values.
drop type public.membership_role;
drop type public.org_type;
drop type public.staff_role;

create type public.membership_role as enum ('BRAND', 'PARTNER');
create type public.org_type as enum ('BRAND', 'PARTNER');
create type public.staff_role as enum ('ADMIN');
comment on type public.org_type is 'Organization category; membership role must match.';
comment on type public.membership_role is 'Role inside an organization; must match organization type.';
comment on type public.staff_role is 'Internal staff capability (ADMIN). Provisioned by trusted admin tooling only.';
comment on table public.organizations is 'Brand or collection/processing partner organization.';
comment on table public.staff_roles is 'Internal admin capability. Provisioned by trusted admin tooling only.';

alter table public.organizations alter column type type public.org_type using type::public.org_type;
alter table public.memberships alter column role type public.membership_role using role::public.membership_role;
alter table public.staff_roles alter column role type public.staff_role using role::public.staff_role;

-- 5) Recreate the security-definer helpers on the new types.
create function public.is_org_member(
  target_org_id uuid,
  allowed_roles public.membership_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.memberships m
    join public.organizations o on o.id = m.org_id
    where m.user_id = auth.uid()
      and m.org_id = target_org_id
      and o.active
      and (allowed_roles is null or m.role = any (allowed_roles))
  );
$$;

create function public.has_staff_role(allowed_roles public.staff_role[])
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.staff_roles sr
    where sr.user_id = auth.uid()
      and allowed_roles is not null
      and sr.role = any (allowed_roles)
  );
$$;

create function public.is_active_org(target_org_id uuid, expected_type public.org_type)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.organizations o
    where o.id = target_org_id
      and o.active
      and o.type = expected_type
  );
$$;

comment on function public.is_active_org(uuid, public.org_type) is
  'Catalog helper: is the organization active and of the expected type? Used by public read policies.';

revoke all on function public.is_org_member(uuid, public.membership_role[]) from public, anon;
revoke all on function public.has_staff_role(public.staff_role[]) from public, anon;
revoke all on function public.is_active_org(uuid, public.org_type) from public, anon;
grant execute on function public.is_org_member(uuid, public.membership_role[]) to authenticated, service_role;
grant execute on function public.has_staff_role(public.staff_role[]) to authenticated, service_role;
grant execute on function public.is_active_org(uuid, public.org_type) to anon, authenticated, service_role;

-- 6) Recreate the guest catalog projection.
create view public.catalog_products as
select
  p.id,
  p.sku,
  p.name,
  p.form,
  p.material_category,
  p.reference_weight_g,
  o.name as brand_name
from public.products p
join public.organizations o on o.id = p.brand_id
where p.eligible
  and o.active
  and o.type = 'BRAND';

comment on view public.catalog_products is
  'Guest-readable catalog projection: eligible SKUs of active brands, no rates.';
grant select on table public.catalog_products to anon, authenticated;

-- 7) Recreate the RLS policies with four-role semantics.
create policy claims_owner_or_review_queue on public.claims for select to authenticated using (
  consumer_id = (select auth.uid()) or (status = 'REVIEW_REQUIRED'
    and public.has_staff_role(array['ADMIN']::public.staff_role[]))
);

create policy collection_points_select_public
  on public.collection_points
  for select
  to anon, authenticated
  using (active and public.is_active_org(partner_id, 'PARTNER'));

create policy collection_points_select_partner_scope
  on public.collection_points
  for select
  to authenticated
  using (
    public.is_org_member(partner_id, array['PARTNER']::public.membership_role[])
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

create policy ledger_entries_select_scoped
  on public.ledger_entries
  for select
  to authenticated
  using (
    beneficiary_user_id = (select auth.uid())
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
    or (
      beneficiary_user_id is null and (
        public.is_org_member(beneficiary_org_id, array['PARTNER']::public.membership_role[])
        or exists (
          select 1
          from public.campaigns c
          where c.id = ledger_entries.campaign_id
            and public.is_org_member(c.brand_id, array['BRAND']::public.membership_role[])
        )
      )
    )
  );

create policy memberships_select_own_or_admin
  on public.memberships
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

create policy organizations_select_member_or_admin
  on public.organizations
  for select
  to authenticated
  using (
    public.is_org_member(id)
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

create policy point_assignments_select_own_or_partner
  on public.point_assignments
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
    or exists (
      select 1
      from public.collection_points cp
      where cp.id = point_assignments.point_id
        and public.is_org_member(cp.partner_id, array['PARTNER']::public.membership_role[])
    )
  );

create policy products_select_brand_scope
  on public.products
  for select
  to authenticated
  using (
    public.is_org_member(brand_id, array['BRAND']::public.membership_role[])
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

create policy products_select_catalog
  on public.products
  for select
  to authenticated
  using (eligible and public.is_active_org(brand_id, 'BRAND'));

create policy campaigns_select_brand_scope
  on public.campaigns
  for select
  to authenticated
  using (
    public.is_org_member(brand_id, array['BRAND']::public.membership_role[])
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

create policy campaign_rates_select_brand_scope
  on public.campaign_rates
  for select
  to authenticated
  using (
    public.has_staff_role(array['ADMIN']::public.staff_role[])
    or exists (
      select 1
      from public.campaigns c
      where c.id = campaign_rates.campaign_id
        and public.is_org_member(c.brand_id, array['BRAND']::public.membership_role[])
    )
  );

create policy staff_roles_select_own_or_admin
  on public.staff_roles
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

-- 8) Review and evidence helpers: ADMIN staff only.
create or replace function private.can_read_claim_evidence(target_claim uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.claims c where c.id = target_claim and (
    c.consumer_id = auth.uid() or (c.status = 'REVIEW_REQUIRED'
      and public.has_staff_role(array['ADMIN']::public.staff_role[]))
  ));
$$;

create or replace function private.validate_vision_result() returns trigger
language plpgsql set search_path = '' as $$
declare candidate jsonb; reason jsonb;
begin
  for candidate in select value from jsonb_array_elements(new.candidates) loop
    if jsonb_typeof(candidate) <> 'object'
       or not exists (select 1 from public.products p join public.organizations o on o.id = p.brand_id
         where p.id::text = candidate->>'product_id' and p.eligible and o.active)
    then raise exception using errcode = '23514', message = 'INVALID_CANDIDATE'; end if;
  end loop;
  for reason in select value from jsonb_array_elements(new.reasons) loop
    if jsonb_typeof(reason) <> 'string' or char_length(reason #>> '{}') not between 1 and 240
    then raise exception using errcode = '23514', message = 'INVALID_REVIEW_REASON'; end if;
  end loop;
  if new.reviewed_by is not null and not exists (
    select 1 from public.staff_roles where user_id = new.reviewed_by and role = 'ADMIN'
  ) then raise exception using errcode = '23514', message = 'FORBIDDEN'; end if;
  return new;
end;
$$;

create or replace function private.review_claim(p_claim_id uuid,p_decision text,p_product_id uuid,p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare claim public.claims; candidates jsonb := '[]';
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not public.has_staff_role(array['ADMIN']::public.staff_role[]) then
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

create or replace function private.consume_claim_request_slot(p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare quota integer; duration interval; count_used integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if p_operation in ('claim_upload','claim_identify','claim_confirm','token_reissue','reward_redeem') and private.is_consumer() then
    quota:=10; duration:=interval '10 minutes';
  elsif p_operation='evidence_read' then quota:=60; duration:=interval '1 minute';
  elsif p_operation in ('partner_lookup','partner_verify') and private.is_partner() then quota:=60; duration:=interval '1 minute';
  elsif p_operation in ('review_read','review_decision') and public.has_staff_role(array['ADMIN']::public.staff_role[]) then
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

-- 9) Batch recovery: processing is performed by a PARTNER organization.
-- Batches keep distinct partner_id (collection) and processor_id (processing)
-- organizations, so tenant isolation stays per-batch and per-organization.
create or replace function private.is_processor() returns boolean
language sql stable security definer set search_path='' as $$
  select private.is_partner();
$$;

create or replace function private.processor_controls_batch(p_batch_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.batches b where b.id=p_batch_id
    and public.is_org_member(b.processor_id,array['PARTNER']::public.membership_role[]));
$$;

create or replace function private.consume_batch_slot(p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare maximum integer; period interval; n integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_partner() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if p_operation='batch_command' then maximum:=30;period:=interval '1 minute';
  elsif p_operation='batch_read' then maximum:=60;period:=interval '1 minute';
  elsif p_operation='recovery_upload' then maximum:=10;period:=interval '10 minutes';
  else raise exception using errcode='22023',message='VALIDATION_ERROR'; end if;
  insert into private.claim_request_limits as q(actor_id,operation,window_start,attempts) values(auth.uid(),p_operation,clock_timestamp(),1)
  on conflict(actor_id,operation) do update set
    attempts=case when q.window_start<=clock_timestamp()-period then 1 else q.attempts+1 end,
    window_start=case when q.window_start<=clock_timestamp()-period then clock_timestamp() else q.window_start end returning attempts into n;
  return n<=maximum;
end; $$;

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

-- p_scope selects the batch side: 'COLLECTION' (partner_id) or 'PROCESSING'
-- (processor_id). Both are PARTNER organizations after the merge; the per-row
-- organization filter keeps tenant isolation.
drop function if exists public.list_batches(text,integer,timestamptz,uuid);
drop function if exists private.list_batches(text,integer,timestamptz,uuid);
create function private.list_batches(p_scope text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare rows jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if p_scope is null or p_scope not in ('COLLECTION','PROCESSING') or not private.is_partner()
    then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_batch_slot('batch_read') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_limit is null or p_limit not between 1 and 100 or((p_before_id is null)<>(p_before_created_at is null))
    then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.batch_id desc),'[]') into rows from (
    select b.id batch_id,b.status,b.brand_id,b.partner_id,b.processor_id,b.material_category,b.created_at,b.is_demo,
      (select coalesce(sum(v.measured_weight_g),0) from public.batch_items bi join public.verifications v on v.claim_id=bi.claim_id where bi.batch_id=b.id) collected_weight_g,
      (select count(*) from public.batch_items where batch_id=b.id) item_count
    from public.batches b where public.is_org_member(case when p_scope='COLLECTION' then b.partner_id else b.processor_id end,
        array['PARTNER']::public.membership_role[])
      and(p_before_id is null or(b.created_at,b.id)<(p_before_created_at,p_before_id)) order by b.created_at desc,b.id desc limit p_limit+1
  ) q;
  return jsonb_build_object('data',rows);
end; $$;
create function public.list_batches(p_scope text,p_limit integer,p_before_created_at timestamptz,p_before_id uuid) returns jsonb
language sql security invoker set search_path='' as $$
  select private.list_batches(p_scope,p_limit,p_before_created_at,p_before_id);
$$;
revoke all on function private.list_batches(text,integer,timestamptz,uuid),public.list_batches(text,integer,timestamptz,uuid)
  from public,anon,authenticated,service_role;
grant execute on function private.list_batches(text,integer,timestamptz,uuid),public.list_batches(text,integer,timestamptz,uuid)
  to authenticated;
