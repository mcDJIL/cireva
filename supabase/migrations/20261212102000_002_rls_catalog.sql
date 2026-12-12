-- 002 (RLS) — default-deny policies for catalog, points, campaigns and ledger.
-- Baseline: RLS matrix and API contract.
-- Public read is limited to eligible SKUs and active points; rates, budgets and
-- ledger rows are visible only to the owning brand (or admin staff).

create or replace function public.is_active_org(
  target_org_id uuid,
  expected_type public.org_type
)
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

alter table public.collection_points enable row level security;
alter table public.point_assignments enable row level security;
alter table public.products enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_rates enable row level security;
alter table public.ledger_entries enable row level security;

-- Collection points: active points are public; partner staff see their own.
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

-- Point assignments: own assignment, partner scope of the point, or admin.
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

-- Products: eligible SKUs of active brands are readable by signed-in users;
-- brand members and admin staff see their full catalog metadata.
create policy products_select_catalog
  on public.products
  for select
  to authenticated
  using (eligible and public.is_active_org(brand_id, 'BRAND'));

create policy products_select_brand_scope
  on public.products
  for select
  to authenticated
  using (
    public.is_org_member(brand_id, array['BRAND']::public.membership_role[])
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

-- Campaigns: owning brand members and admin staff only. Never public.
create policy campaigns_select_brand_scope
  on public.campaigns
  for select
  to authenticated
  using (
    public.is_org_member(brand_id, array['BRAND']::public.membership_role[])
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

-- Rates: scoped through the owning campaign. Not exposed to consumers.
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

-- Ledger: own beneficiary entries, own campaign entries, or admin staff.
create policy ledger_entries_select_scoped
  on public.ledger_entries
  for select
  to authenticated
  using (
    beneficiary_user_id = (select auth.uid())
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
    or exists (
      select 1
      from public.campaigns c
      where c.id = ledger_entries.campaign_id
        and public.is_org_member(c.brand_id, array['BRAND']::public.membership_role[])
    )
  );

-- No INSERT/UPDATE/DELETE policies exist for these tables: writes are limited
-- to service-role tooling and, later, authorized RPCs.
revoke all on table public.collection_points from public, anon, authenticated;
revoke all on table public.point_assignments from public, anon, authenticated;
revoke all on table public.products from public, anon, authenticated;
revoke all on table public.campaigns from public, anon, authenticated;
revoke all on table public.campaign_rates from public, anon, authenticated;
revoke all on table public.ledger_entries from public, anon, authenticated;

grant select on table public.collection_points to anon, authenticated;
grant select on table public.point_assignments to authenticated;
grant select on table public.products to authenticated;
grant select on table public.campaigns to authenticated;
grant select on table public.campaign_rates to authenticated;
grant select on table public.ledger_entries to authenticated;

grant select, insert, update, delete on table public.collection_points to service_role;
grant select, insert, update, delete on table public.point_assignments to service_role;
grant select, insert, update, delete on table public.products to service_role;
grant select, insert, update, delete on table public.campaigns to service_role;
grant select, insert, update, delete on table public.campaign_rates to service_role;
grant select, insert, update, delete on table public.ledger_entries to service_role;

-- Public catalog projection. Runs as the view owner so guests do not need a
-- grant on products/organizations; it exposes only eligible SKUs of active
-- brands and never internal rates or budget data.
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
grant select on table public.campaign_funding_reconciliation to authenticated;

revoke all on function public.is_active_org(uuid, public.org_type) from public, anon;
grant execute on function public.is_active_org(uuid, public.org_type)
  to anon, authenticated, service_role;

revoke all on function public.enforce_point_partner_type()
  from public, anon, authenticated, service_role;
revoke all on function public.enforce_point_assignment()
  from public, anon, authenticated, service_role;
revoke all on function public.enforce_product_brand_type()
  from public, anon, authenticated, service_role;
revoke all on function public.enforce_campaign_brand_type()
  from public, anon, authenticated, service_role;
revoke all on function public.campaign_rates_guard()
  from public, anon, authenticated, service_role;
revoke all on function public.ledger_entries_append_only()
  from public, anon, authenticated, service_role;
revoke all on function public.ledger_entries_apply_funding()
  from public, anon, authenticated, service_role;
