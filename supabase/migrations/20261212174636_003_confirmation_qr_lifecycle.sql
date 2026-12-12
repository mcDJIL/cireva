-- T10: pending confirmation and bearer-token lifecycle. No budget/ledger mutation.
create table public.dropoff_tokens (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims(id) on delete restrict,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (expires_at > created_at),
  check (used_at is null or used_at >= created_at),
  check (revoked_at is null or revoked_at >= created_at),
  check (used_at is null or revoked_at is null)
);
create unique index dropoff_tokens_one_active_claim_idx on public.dropoff_tokens(claim_id)
  where used_at is null and revoked_at is null;
create index dropoff_tokens_claim_idx on public.dropoff_tokens(claim_id);
alter table public.dropoff_tokens enable row level security;
revoke all on public.dropoff_tokens from public,anon,authenticated,service_role;

create function private.guard_dropoff_token() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then raise exception using errcode='23514',message='TOKEN_IMMUTABLE'; end if;
  if new.id<>old.id or new.claim_id<>old.claim_id or new.token_hash<>old.token_hash
    or new.expires_at<>old.expires_at or new.created_at<>old.created_at
    or (old.used_at is not null and new.used_at is distinct from old.used_at)
    or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at)
  then raise exception using errcode='23514',message='TOKEN_IMMUTABLE'; end if;
  return new;
end;
$$;
create trigger dropoff_tokens_guard before update or delete on public.dropoff_tokens
for each row execute function private.guard_dropoff_token();

create function private.is_partner() returns boolean
language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (
    select 1 from public.memberships m join public.organizations o on o.id=m.org_id
    where m.user_id=auth.uid() and m.role='PARTNER' and o.type='PARTNER' and o.active
  );
$$;
alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check
  check (operation in ('claim_upload','evidence_read','claim_identify','review_read','review_decision',
    'claim_confirm','token_reissue','partner_lookup'));
create or replace function private.consume_claim_request_slot(p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare quota integer; duration interval; count_used integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if p_operation in ('claim_upload','claim_identify','claim_confirm','token_reissue') and private.is_consumer() then
    quota:=10; duration:=interval '10 minutes';
  elsif p_operation='evidence_read' then quota:=60; duration:=interval '1 minute';
  elsif p_operation='partner_lookup' and private.is_partner() then quota:=60; duration:=interval '1 minute';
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

-- Known denials return an internal envelope rather than raising: quotas must
-- commit for invalid/unknown/revoked token attempts, including direct RPC calls.
create function private.confirm_claim(p_claim_id uuid,p_candidate_id uuid,p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare claim public.claims; product public.products; rate public.campaign_rates;
  attempt public.vision_results; rate_ids uuid[]; moment timestamptz; token_expiry timestamptz; snapshot jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_consumer() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_claim_request_slot('claim_confirm') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_candidate_id is null then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select * into claim from public.claims where id=p_claim_id and consumer_id=auth.uid() for update;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  if claim.status<>'AWAITING_CONFIRMATION' or claim.rate_snapshot is not null then return jsonb_build_object('error','INVALID_STATE'); end if;
  perform id from public.dropoff_tokens where claim_id=claim.id order by id for update;
  if found then return jsonb_build_object('error','INVALID_STATE'); end if;
  select * into attempt from public.vision_results where claim_id=claim.id order by created_at desc,id desc limit 1;
  if not found or attempt.decision not in ('SUGGEST','APPROVE') or not
    (attempt.candidates @> jsonb_build_array(jsonb_build_object('product_id',p_candidate_id)))
  then return jsonb_build_object('error','INVALID_CANDIDATE'); end if;
  select p.* into product from public.products p join public.organizations o on o.id=p.brand_id
    where p.id=p_candidate_id and p.eligible and o.active and o.type='BRAND' for share of p,o;
  if not found then return jsonb_build_object('error','INVALID_CANDIDATE'); end if;
  perform p.id from public.collection_points p join public.organizations o on o.id=p.partner_id
    where p.id=claim.point_id and p.active and o.active and o.type='PARTNER' for share of p,o;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  -- Claim -> token -> campaigns (sorted). Campaign/rate management must use the same order.
  perform id from public.campaigns where brand_id=product.brand_id order by id for share;
  moment:=clock_timestamp();
  select array_agg(r.id order by r.id) into rate_ids from public.campaign_rates r
    join public.campaigns c on c.id=r.campaign_id
    where r.product_id=product.id and c.brand_id=product.brand_id and c.status='ACTIVE'
      and r.effective_at<=moment and (r.ends_at is null or r.ends_at>moment);
  if coalesce(cardinality(rate_ids),0)<>1 then return jsonb_build_object('error','RATE_UNAVAILABLE'); end if;
  select * into rate from public.campaign_rates where id=rate_ids[1] for share;
  moment:=clock_timestamp();
  if rate.effective_at>moment or (rate.ends_at is not null and rate.ends_at<=moment) then return jsonb_build_object('error','RATE_UNAVAILABLE'); end if;
  snapshot:=jsonb_build_object('rate_id',rate.id,'rate_version',rate.version,'campaign_id',rate.campaign_id,
    'product_id',product.id,'points_award',rate.points_award,'consumer_cost_rp',rate.consumer_cost_rp,
    'partner_fee_rp',rate.partner_fee_rp,'processor_fee_rp',rate.processor_fee_rp,'platform_fee_rp',rate.platform_fee_rp);
  token_expiry:=moment+interval '30 minutes';
  begin
    update public.claims set product_id=product.id,campaign_rate_id=rate.id,rate_snapshot=snapshot,
      expires_at=moment+interval '24 hours',status='READY_FOR_DROPOFF' where id=claim.id;
    insert into public.dropoff_tokens(claim_id,token_hash,created_at,expires_at)
      values(claim.id,p_token_hash,moment,token_expiry);
  exception when unique_violation then return jsonb_build_object('error','DUPLICATE_REQUEST'); end;
  return jsonb_build_object('data',jsonb_build_object('claim_id',claim.id,'status','READY_FOR_DROPOFF',
    'token_expires_at',token_expiry,'claim_expires_at',moment+interval '24 hours','pending_points',rate.points_award,'is_demo',true));
end;
$$;

create function private.reissue_dropoff_token(p_claim_id uuid,p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare claim public.claims; moment timestamptz; token_expiry timestamptz;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_consumer() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_claim_request_slot('token_reissue') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select * into claim from public.claims where id=p_claim_id and consumer_id=auth.uid() for update;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  if claim.status='EXPIRED' or (claim.status='READY_FOR_DROPOFF' and claim.expires_at<=clock_timestamp()) then return jsonb_build_object('error','CLAIM_EXPIRED'); end if;
  if claim.status<>'READY_FOR_DROPOFF' then return jsonb_build_object('error','INVALID_STATE'); end if;
  perform id from public.dropoff_tokens where claim_id=claim.id order by id for update;
  if exists(select 1 from public.dropoff_tokens where claim_id=claim.id and used_at is not null) then return jsonb_build_object('error','TOKEN_USED'); end if;
  moment:=clock_timestamp();
  if claim.expires_at<=moment then return jsonb_build_object('error','CLAIM_EXPIRED'); end if;
  token_expiry:=least(moment+interval '30 minutes',claim.expires_at);
  begin
    update public.dropoff_tokens set revoked_at=moment where claim_id=claim.id and used_at is null and revoked_at is null;
    insert into public.dropoff_tokens(claim_id,token_hash,created_at,expires_at) values(claim.id,p_token_hash,moment,token_expiry);
  exception when unique_violation then return jsonb_build_object('error','DUPLICATE_REQUEST'); end;
  return jsonb_build_object('data',jsonb_build_object('claim_id',claim.id,'status','READY_FOR_DROPOFF',
    'token_expires_at',token_expiry,'claim_expires_at',claim.expires_at,'pending_points',claim.rate_snapshot->'points_award','is_demo',true));
end;
$$;

create function private.lookup_dropoff(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare claim public.claims; token public.dropoff_tokens; claim_uuid uuid; point_name text; moment timestamptz;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_partner() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_claim_request_slot('partner_lookup') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  select claim_id into claim_uuid from public.dropoff_tokens where token_hash=p_token_hash;
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  select * into claim from public.claims where id=claim_uuid for update;
  select p.name into point_name from public.collection_points p
    join public.point_assignments a on a.point_id=p.id and a.user_id=auth.uid()
    join public.memberships m on m.user_id=auth.uid() and m.org_id=p.partner_id and m.role='PARTNER'
    join public.organizations o on o.id=m.org_id
    where p.id=claim.point_id and p.active and o.active and o.type='PARTNER';
  if not found then return jsonb_build_object('error','NOT_FOUND'); end if;
  select * into token from public.dropoff_tokens where token_hash=p_token_hash for update;
  moment:=clock_timestamp();
  if claim.status='EXPIRED' or claim.expires_at<=moment then return jsonb_build_object('error','CLAIM_EXPIRED'); end if;
  if token.used_at is not null then return jsonb_build_object('error','TOKEN_USED'); end if;
  if token.revoked_at is not null then return jsonb_build_object('error','TOKEN_REVOKED'); end if;
  if token.expires_at<=moment then return jsonb_build_object('error','TOKEN_EXPIRED'); end if;
  if claim.status<>'READY_FOR_DROPOFF' then return jsonb_build_object('error','INVALID_STATE'); end if;
  return jsonb_build_object('data',jsonb_build_object('claim_id',claim.id,'status',claim.status,
    'point_id',claim.point_id,'collection_point',point_name,'pending_points',claim.rate_snapshot->'points_award',
    'token_expires_at',token.expires_at,'claim_expires_at',claim.expires_at,'is_demo',true,
    'product',(select jsonb_build_object('id',p.id,'sku',p.sku,'name',p.name,'material_category',p.material_category)
      from public.products p where p.id=claim.product_id)));
end;
$$;

create function public.confirm_claim(p_claim_id uuid,p_candidate_id uuid,p_token_hash text) returns jsonb
language sql security invoker set search_path='' as $$ select private.confirm_claim(p_claim_id,p_candidate_id,p_token_hash); $$;
create function public.reissue_dropoff_token(p_claim_id uuid,p_token_hash text) returns jsonb
language sql security invoker set search_path='' as $$ select private.reissue_dropoff_token(p_claim_id,p_token_hash); $$;
create function public.lookup_dropoff(p_token_hash text) returns jsonb
language sql security invoker set search_path='' as $$ select private.lookup_dropoff(p_token_hash); $$;
revoke all on function private.guard_dropoff_token(),private.is_partner(),private.confirm_claim(uuid,uuid,text),
  private.reissue_dropoff_token(uuid,text),private.lookup_dropoff(text),public.confirm_claim(uuid,uuid,text),
  public.reissue_dropoff_token(uuid,text),public.lookup_dropoff(text) from public,anon,authenticated,service_role;
grant execute on function private.confirm_claim(uuid,uuid,text),private.reissue_dropoff_token(uuid,text),private.lookup_dropoff(text),
  public.confirm_claim(uuid,uuid,text),public.reissue_dropoff_token(uuid,text),public.lookup_dropoff(text) to authenticated;
