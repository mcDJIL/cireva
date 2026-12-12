-- 002 — collection points, catalog products, campaigns and immutable rate versions.
-- Baseline: schema database dan task T05.
-- Depends on 001 (organizations, memberships). Writes stay service-role only
-- until the T12/T18 RPCs exist; this migration adds no client write grants.

create type public.material_category as enum (
  'GLASS',
  'PET',
  'HDPE',
  'PP',
  'PMMA',
  'ALUMINIUM',
  'MIXED',
  'UNKNOWN'
);

create type public.campaign_status as enum ('DRAFT', 'ACTIVE', 'PAUSED', 'CLOSED');

comment on type public.material_category is 'Catalog material category; never a sensor measurement.';
comment on type public.campaign_status is 'Campaign lifecycle; rates are only effective while the campaign is ACTIVE.';

create table public.collection_points (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.organizations (id) on delete restrict,
  name text not null,
  address text not null,
  active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collection_points_name_len check (char_length(btrim(name)) between 1 and 120),
  constraint collection_points_address_len check (char_length(btrim(address)) between 1 and 240)
);

comment on table public.collection_points is 'Partner-operated drop-off point. Public fields only; no contact PII.';

create table public.point_assignments (
  user_id uuid not null references auth.users (id) on delete cascade,
  point_id uuid not null references public.collection_points (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, point_id)
);

comment on table public.point_assignments is 'Partner staff assignment to a drop-off point; requires PARTNER membership.';

create table public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.organizations (id) on delete restrict,
  sku text not null,
  name text not null,
  form text not null,
  material_category public.material_category not null,
  material_catalog jsonb not null default '{}'::jsonb,
  reference_weight_g integer,
  eligible boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_sku_len check (char_length(btrim(sku)) between 1 and 64),
  constraint products_name_len check (char_length(btrim(name)) between 1 and 120),
  constraint products_form_len check (char_length(btrim(form)) between 1 and 60),
  constraint products_reference_weight_positive check (
    reference_weight_g is null or reference_weight_g > 0
  ),
  constraint products_material_catalog_object check (jsonb_typeof(material_catalog) = 'object'),
  constraint products_brand_sku_unique unique (brand_id, sku)
);

comment on table public.products is
  'Eligible SKU catalog. material_catalog jsonb keys: category, components[], source, notes.';
comment on column public.products.material_catalog is
  'Catalog metadata, not a measurement: {"category":"PET","components":["bottle"],"source":"catalog"}';

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.organizations (id) on delete restrict,
  name text not null,
  status public.campaign_status not null default 'DRAFT',
  funded_rp bigint not null default 0,
  committed_rp bigint not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_name_len check (char_length(btrim(name)) between 1 and 120),
  constraint campaigns_funded_non_negative check (funded_rp >= 0),
  constraint campaigns_committed_non_negative check (committed_rp >= 0),
  constraint campaigns_committed_within_funded check (committed_rp <= funded_rp),
  constraint campaigns_version_positive check (version >= 1)
);

comment on table public.campaigns is
  'Demo campaign budget. funded_rp is maintained from DEMO_FUNDING ledger entries; all amounts are demo obligations.';

create table public.campaign_rates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete restrict,
  product_id uuid not null references public.products (id) on delete restrict,
  version integer not null,
  points_award integer not null,
  consumer_cost_rp integer not null,
  partner_fee_rp integer not null,
  processor_fee_rp integer not null,
  platform_fee_rp integer not null,
  effective_at timestamptz not null,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  constraint campaign_rates_version_positive check (version >= 1),
  constraint campaign_rates_points_non_negative check (points_award >= 0),
  constraint campaign_rates_consumer_cost_non_negative check (consumer_cost_rp >= 0),
  constraint campaign_rates_partner_fee_non_negative check (partner_fee_rp >= 0),
  constraint campaign_rates_processor_fee_non_negative check (processor_fee_rp >= 0),
  constraint campaign_rates_platform_fee_non_negative check (platform_fee_rp >= 0),
  constraint campaign_rates_window check (ends_at is null or ends_at > effective_at),
  constraint campaign_rates_version_unique unique (campaign_id, product_id, version)
);

comment on table public.campaign_rates is
  'Append-only tariff versions. Monetary fields and effective_at are immutable; changes create a new version.';
comment on column public.campaign_rates.points_award is
  'Points per accepted item; server snapshots this value at confirmation.';

create index collection_points_partner_id_idx on public.collection_points (partner_id);
create index point_assignments_point_id_idx on public.point_assignments (point_id);
create index products_brand_id_idx on public.products (brand_id);
create index products_material_category_idx on public.products (material_category);
create index campaigns_brand_id_idx on public.campaigns (brand_id);
create index campaign_rates_product_effective_idx on public.campaign_rates (product_id, effective_at);
create index campaign_rates_campaign_id_idx on public.campaign_rates (campaign_id);

create trigger collection_points_set_updated_at
before update on public.collection_points
for each row execute function public.set_updated_at();

create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

create trigger campaigns_set_updated_at
before update on public.campaigns
for each row execute function public.set_updated_at();

-- A collection point belongs to a PARTNER organization.
create or replace function public.enforce_point_partner_type()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_type public.org_type;
begin
  select o.type into target_type
  from public.organizations o
  where o.id = new.partner_id;

  if target_type is null then
    raise exception using errcode = '23503', message = 'ORG_NOT_FOUND';
  end if;

  if target_type <> 'PARTNER' then
    raise exception using errcode = '23514', message = 'POINT_PARTNER_TYPE_MISMATCH';
  end if;

  return new;
end;
$$;

create trigger collection_points_enforce_partner_type
before insert or update of partner_id on public.collection_points
for each row execute function public.enforce_point_partner_type();

-- A point assignment requires PARTNER membership in the point owner.
create or replace function public.enforce_point_assignment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  allowed boolean;
begin
  select exists (
    select 1
    from public.collection_points cp
    join public.memberships m
      on m.org_id = cp.partner_id
     and m.user_id = new.user_id
     and m.role = 'PARTNER'
    where cp.id = new.point_id
  ) into allowed;

  if not allowed then
    raise exception using errcode = '23514', message = 'POINT_ASSIGNMENT_REQUIRES_PARTNER';
  end if;

  return new;
end;
$$;

create trigger point_assignments_enforce_partner
before insert or update on public.point_assignments
for each row execute function public.enforce_point_assignment();

-- A product belongs to a BRAND organization.
create or replace function public.enforce_product_brand_type()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_type public.org_type;
begin
  select o.type into target_type
  from public.organizations o
  where o.id = new.brand_id;

  if target_type is null then
    raise exception using errcode = '23503', message = 'ORG_NOT_FOUND';
  end if;

  if target_type <> 'BRAND' then
    raise exception using errcode = '23514', message = 'PRODUCT_BRAND_TYPE_MISMATCH';
  end if;

  return new;
end;
$$;

create trigger products_enforce_brand_type
before insert or update of brand_id on public.products
for each row execute function public.enforce_product_brand_type();

-- A campaign belongs to a BRAND organization.
create or replace function public.enforce_campaign_brand_type()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_type public.org_type;
begin
  select o.type into target_type
  from public.organizations o
  where o.id = new.brand_id;

  if target_type is null then
    raise exception using errcode = '23503', message = 'ORG_NOT_FOUND';
  end if;

  if target_type <> 'BRAND' then
    raise exception using errcode = '23514', message = 'CAMPAIGN_BRAND_TYPE_MISMATCH';
  end if;

  return new;
end;
$$;

create trigger campaigns_enforce_brand_type
before insert or update of brand_id on public.campaigns
for each row execute function public.enforce_campaign_brand_type();

-- Rate guard: brand consistency, no overlapping effective windows, and
-- append-only semantics. Only ends_at may change on an existing version.
create or replace function public.campaign_rates_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  campaign_brand uuid;
  product_brand uuid;
  overlapping boolean;
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '23514', message = 'RATE_IMMUTABLE';
  end if;

  if tg_op = 'UPDATE' then
    if new.campaign_id <> old.campaign_id
      or new.product_id <> old.product_id
      or new.version <> old.version
      or new.points_award <> old.points_award
      or new.consumer_cost_rp <> old.consumer_cost_rp
      or new.partner_fee_rp <> old.partner_fee_rp
      or new.processor_fee_rp <> old.processor_fee_rp
      or new.platform_fee_rp <> old.platform_fee_rp
      or new.effective_at <> old.effective_at
      or new.created_at <> old.created_at then
      raise exception using errcode = '23514', message = 'RATE_IMMUTABLE';
    end if;
  end if;

  select c.brand_id into campaign_brand
  from public.campaigns c
  where c.id = new.campaign_id;

  if campaign_brand is null then
    raise exception using errcode = '23503', message = 'CAMPAIGN_NOT_FOUND';
  end if;

  select p.brand_id into product_brand
  from public.products p
  where p.id = new.product_id;

  if product_brand is null then
    raise exception using errcode = '23503', message = 'PRODUCT_NOT_FOUND';
  end if;

  if campaign_brand <> product_brand then
    raise exception using errcode = '23514', message = 'RATE_BRAND_MISMATCH';
  end if;

  -- Serialize version writes for the same campaign/product before checking
  -- overlap, so two concurrent inserts cannot both pass.
  perform pg_advisory_xact_lock(
    hashtext(new.campaign_id::text || ':' || new.product_id::text)
  );

  select exists (
    select 1
    from public.campaign_rates r
    where r.campaign_id = new.campaign_id
      and r.product_id = new.product_id
      and r.id <> new.id
      and tstzrange(r.effective_at, r.ends_at, '[)')
        && tstzrange(new.effective_at, new.ends_at, '[)')
  ) into overlapping;

  if overlapping then
    raise exception using errcode = '23514', message = 'RATE_OVERLAP';
  end if;

  return new;
end;
$$;

create trigger campaign_rates_guard
before insert or update or delete on public.campaign_rates
for each row execute function public.campaign_rates_guard();
