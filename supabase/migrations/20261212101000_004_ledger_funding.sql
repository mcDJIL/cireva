-- 004 (partial) — append-only ledger and demo funding reconciliation.
-- Baseline: schema database §2 (ledger_entries), §3 and §4.
-- T05 only needs the funding path, so this migration introduces the ledger
-- table, its append-only guard and the DEMO_FUNDING accounting. Claims,
-- batches, audit and idempotency tables stay in their own later migrations.
-- The claim_id column intentionally has no FK until 003 creates claims.

create type public.ledger_event_type as enum (
  'CONSUMER_POINTS_CREDIT',
  'CONSUMER_COST_EARNED',
  'PARTNER_FEE_EARNED',
  'PROCESSOR_FEE_RESERVED',
  'PLATFORM_FEE_EARNED',
  'PROCESSOR_RESERVE_RELEASE',
  'PROCESSOR_FEE_EARNED',
  'DEMO_FUNDING',
  'REWARD_POINTS_DEBIT',
  'CORRECTION'
);

create type public.ledger_direction as enum ('CREDIT', 'DEBIT');

comment on type public.ledger_event_type is
  'Append-only demo obligation events in the ledger catalog.';

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid,
  campaign_id uuid references public.campaigns (id) on delete restrict,
  beneficiary_user_id uuid,
  beneficiary_org_id uuid references public.organizations (id) on delete restrict,
  event_type public.ledger_event_type not null,
  amount_points integer not null default 0,
  amount_rp bigint not null default 0,
  direction public.ledger_direction not null,
  reversal_of uuid references public.ledger_entries (id) on delete restrict,
  event_key text not null unique,
  idempotency_key text,
  created_at timestamptz not null default now(),
  constraint ledger_entries_points_non_negative check (amount_points >= 0),
  constraint ledger_entries_rp_non_negative check (amount_rp >= 0),
  constraint ledger_entries_event_key_len check (char_length(btrim(event_key)) between 1 and 200)
);

comment on table public.ledger_entries is
  'Append-only demo ledger. No payouts. beneficiary_user_id references auth.users without a cascade so history is never rewritten.';
comment on column public.ledger_entries.event_key is
  'Deterministic idempotency key, e.g. funding:<actor>:<key> or claim:<id>:points.';

create index ledger_entries_campaign_id_idx on public.ledger_entries (campaign_id, created_at);
create index ledger_entries_beneficiary_user_id_idx
  on public.ledger_entries (beneficiary_user_id, created_at);

-- Ledger rows are never updated or deleted, including by the service role.
create or replace function public.ledger_entries_append_only()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception using errcode = '23514', message = 'LEDGER_APPEND_ONLY';
end;
$$;

create trigger ledger_entries_append_only
before update or delete on public.ledger_entries
for each row execute function public.ledger_entries_append_only();

-- DEMO_FUNDING is the only accounting path in T05: a positive IDR credit tied
-- to a campaign. It maintains campaigns.funded_rp so that
-- funded_rp = SUM(DEMO_FUNDING) by construction.
create or replace function public.ledger_entries_apply_funding()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.event_type <> 'DEMO_FUNDING' then
    return new;
  end if;

  if new.campaign_id is null
    or new.direction <> 'CREDIT'
    or new.amount_rp <= 0
    or new.amount_points <> 0 then
    raise exception using errcode = '23514', message = 'FUNDING_ENTRY_INVALID';
  end if;

  update public.campaigns
  set funded_rp = funded_rp + new.amount_rp
  where id = new.campaign_id;

  if not found then
    raise exception using errcode = '23503', message = 'CAMPAIGN_NOT_FOUND';
  end if;

  return new;
end;
$$;

create trigger ledger_entries_apply_funding
after insert on public.ledger_entries
for each row execute function public.ledger_entries_apply_funding();

-- funding must reconcile with the ledger; committed never exceeds funded.
create view public.campaign_funding_reconciliation
with (security_invoker = true)
as
select
  c.id as campaign_id,
  c.brand_id,
  c.status,
  c.funded_rp,
  coalesce(f.ledger_funding_rp, 0) as ledger_funding_rp,
  c.committed_rp,
  c.funded_rp - c.committed_rp as available_rp,
  c.funded_rp = coalesce(f.ledger_funding_rp, 0) as is_reconciled
from public.campaigns c
left join (
  select le.campaign_id, sum(le.amount_rp) as ledger_funding_rp
  from public.ledger_entries le
  where le.event_type = 'DEMO_FUNDING'
  group by le.campaign_id
) f on f.campaign_id = c.id;

comment on view public.campaign_funding_reconciliation is
  'Read-only reconciliation: funded_rp must equal SUM(DEMO_FUNDING); available = funded - committed.';
