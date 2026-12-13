-- 006 (P1 T22) — fictional reward catalog, atomic point redemption and consumer wallet.
-- Baseline: API contract §2 (GET /rewards, POST /rewards/:id/redeem, GET /wallet)
-- and ledger catalog (REWARD_POINTS_DEBIT already exists).
-- Rules: atomic single-transaction debit, no negative balance, no real payouts,
-- fictional non-promotional catalog, idempotency receipt pattern from T12 (ADR-018).

create type public.reward_category as enum ('BEAUTY_SKINCARE', 'LIFESTYLE', 'CASH_OUT', 'GREEN_IMPACT');

comment on type public.reward_category is
  'Demo reward grouping. CASH_OUT converts points to demo ledger saldo, never real money.';

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  category public.reward_category not null,
  badge text,
  points_cost integer not null check (points_cost > 0),
  sort_order integer not null default 0,
  active boolean not null default true,
  is_demo boolean not null default true check (is_demo),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rewards_title_len check (char_length(btrim(title)) between 1 and 120),
  constraint rewards_description_len check (char_length(btrim(description)) between 1 and 400),
  constraint rewards_badge_len check (badge is null or char_length(btrim(badge)) between 1 and 40),
  constraint rewards_title_unique unique (title)
);

comment on table public.rewards is
  'Fictional non-promotional demo reward catalog; costs are demo point obligations, never cash prices.';

create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.rewards (id) on delete restrict,
  consumer_id uuid not null references public.profiles (id) on delete restrict,
  points_debit integer not null check (points_debit > 0),
  voucher_code text unique,
  status text not null default 'COMPLETED' check (status = 'COMPLETED'),
  is_demo boolean not null default true check (is_demo),
  created_at timestamptz not null default now()
);

create index reward_redemptions_consumer_created_idx
  on public.reward_redemptions (consumer_id, created_at desc);

comment on table public.reward_redemptions is
  'Completed demo redemptions; voucher_code is an owner-visible demo code, not a bearer secret.';

alter table public.rewards enable row level security;
alter table public.reward_redemptions enable row level security;

revoke all on public.rewards, public.reward_redemptions from public, anon, authenticated, service_role;
grant select on public.rewards, public.reward_redemptions to authenticated;

create policy rewards_select_active on public.rewards
  for select to authenticated using (active);
create policy reward_redemptions_select_own on public.reward_redemptions
  for select to authenticated using (consumer_id = (select auth.uid()));

-- Extend the durable request quota with a redemption slot for consumers (10/10 minutes).
alter table private.claim_request_limits drop constraint claim_request_limits_operation_check;
alter table private.claim_request_limits add constraint claim_request_limits_operation_check
  check (operation in ('claim_upload','evidence_read','claim_identify','review_read','review_decision',
    'claim_confirm','token_reissue','partner_lookup','partner_verify','reward_redeem'));

create or replace function private.consume_claim_request_slot(p_operation text) returns boolean
language plpgsql security definer set search_path='' as $$
declare quota integer; duration interval; count_used integer;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if p_operation in ('claim_upload','claim_identify','claim_confirm','token_reissue','reward_redeem') and private.is_consumer() then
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

-- Wallet derivation from the append-only ledger plus pending READY snapshots. No cached balance column.
create function private.consumer_wallet() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'final_points', coalesce((select sum(case l.direction when 'CREDIT' then l.amount_points else -l.amount_points end)
      from public.ledger_entries l
      where l.beneficiary_user_id = (select auth.uid())
        and l.event_type in ('CONSUMER_POINTS_CREDIT','REWARD_POINTS_DEBIT')), 0),
    'pending_points', coalesce((select sum((c.rate_snapshot->>'points_award')::integer)
      from public.claims c
      where c.consumer_id = (select auth.uid())
        and c.status = 'READY_FOR_DROPOFF'
        and c.expires_at is not null and c.expires_at > now()), 0),
    'is_demo', true
  );
$$;

create function public.consumer_wallet() returns jsonb
language sql security invoker set search_path = '' as $$
  select private.consumer_wallet();
$$;

-- Atomic redemption: idempotency receipt -> active demo reward -> per-consumer serialization
-- -> balance check (no negative) -> redemption + REWARD_POINTS_DEBIT ledger + audit + receipt
-- in one transaction. Replay returns the original receipt only after scope recheck.
create function private.redeem_reward(p_reward_id uuid, p_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare reward public.rewards; balance integer; redemption_id uuid; voucher text;
  previous public.idempotency_requests; request_digest text; response jsonb;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTH_REQUIRED'; end if;
  if not private.is_consumer() then raise exception using errcode='42501',message='FORBIDDEN'; end if;
  if not private.consume_claim_request_slot('reward_redeem') then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_reward_id is null or p_key is null or p_key !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$'
    then return jsonb_build_object('error','VALIDATION_ERROR'); end if;
  request_digest:=encode(sha256(convert_to(jsonb_build_object('reward_id',p_reward_id)::text,'UTF8')),'hex');
  select * into previous from public.idempotency_requests
    where actor_id=auth.uid() and operation='reward_redeem' and key=p_key;
  if previous is not null then
    if previous.request_hash = request_digest then
      if not private.is_consumer() then return jsonb_build_object('error','FORBIDDEN'); end if;
      return jsonb_build_object('data',previous.response);
    end if;
    return jsonb_build_object('error','IDEMPOTENCY_CONFLICT');
  end if;
  select * into reward from public.rewards where id=p_reward_id and active and is_demo;
  if reward is null then return jsonb_build_object('error','NOT_FOUND'); end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':reward_redeem',0));
  balance:=coalesce((select sum(case l.direction when 'CREDIT' then l.amount_points else -l.amount_points end)
    from public.ledger_entries l
    where l.beneficiary_user_id=auth.uid()
      and l.event_type in ('CONSUMER_POINTS_CREDIT','REWARD_POINTS_DEBIT')),0);
  if balance < reward.points_cost then return jsonb_build_object('error','INSUFFICIENT_POINTS'); end if;
  redemption_id:=gen_random_uuid();
  if reward.category in ('BEAUTY_SKINCARE','LIFESTYLE') then
    voucher:='CIRV-'||upper(substr(replace(redemption_id::text,'-',''),1,6));
  else
    voucher:=null;
  end if;
  insert into public.reward_redemptions(id,reward_id,consumer_id,points_debit,voucher_code)
    values(redemption_id,reward.id,auth.uid(),reward.points_cost,voucher);
  insert into public.ledger_entries(beneficiary_user_id,event_type,amount_points,amount_rp,direction,event_key)
    values(auth.uid(),'REWARD_POINTS_DEBIT',reward.points_cost,0,'DEBIT','reward_redeem:'||redemption_id::text);
  insert into public.audit_events(entity_type,entity_id,actor_id,action,new_status,metadata)
    values('reward_redemption',redemption_id,auth.uid(),'REDEEM','COMPLETED',
      jsonb_build_object('reward_id',reward.id,'points_debit',reward.points_cost,'is_demo',true));
  response:=jsonb_build_object('redemption_id',redemption_id,'reward_id',reward.id,'title',reward.title,
    'category',reward.category,'points_debit',reward.points_cost,
    'remaining_points',balance-reward.points_cost,'voucher_code',voucher,'is_demo',true);
  insert into public.idempotency_requests(actor_id,operation,key,request_hash,response)
    values(auth.uid(),'reward_redeem',p_key,request_digest,response);
  return jsonb_build_object('data',response);
end;
$$;

create function public.redeem_reward(p_reward_id uuid, p_key text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
  begin return private.redeem_reward(p_reward_id, p_key); end;
$$;

revoke all on function public.consumer_wallet(), public.redeem_reward(uuid, text)
  from public, anon, service_role;
grant execute on function public.consumer_wallet() to authenticated;
grant execute on function public.redeem_reward(uuid, text) to authenticated;

-- Fictional demo catalog. No real brands, stores, payment providers or certified impact.
insert into public.rewards(id,title,description,category,badge,points_cost,sort_order) values
  (gen_random_uuid(),'Voucher Skincare Aurelia 20%','Voucher belanja mitra fiktif demo untuk kategori perawatan kulit; kode voucher tampil di riwayat penukaran.','BEAUTY_SKINCARE','Terpopuler',250,1),
  (gen_random_uuid(),'Voucher Kirana Botanica 25%','Mitra fiktif demo; berlaku untuk produk pilihan katalog demo, tanpa minimal belanja.','BEAUTY_SKINCARE','Mitra demo',350,2),
  (gen_random_uuid(),'Konversi Saldo Demo Rp50.000','Konversi 500 poin menjadi saldo demo tercatat di ledger. Simulasi alokasi; bukan transfer bank atau e-wallet.','CASH_OUT','Pencarian tunai',500,3),
  (gen_random_uuid(),'Voucher Refill Lumira Rp30.000','Mitra stasiun refill fiktif demo; kode voucher tampil di riwayat penukaran.','LIFESTYLE','Mitra demo',300,4),
  (gen_random_uuid(),'Konversi Saldo Demo Rp25.000','Konversi 250 poin menjadi saldo demo tercatat di ledger. Simulasi alokasi; bukan transfer nyata.','CASH_OUT','Pencarian tunai',250,5),
  (gen_random_uuid(),'Adopsi Bibit Mangrove (demo)','Catatan kontribusi demo untuk program restorasi fiktif; bukan sertifikat karbon resmi.','GREEN_IMPACT','Dampak hijau',200,6)
on conflict (title) do nothing;
