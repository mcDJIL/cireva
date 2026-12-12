-- 002 — default-deny RLS and grants for T04 tables.
-- Every table is readable only through the policies below. All writes to
-- memberships, staff roles, and organizations are service-role only, so a
-- client cannot grant itself a role or organization.

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.staff_roles enable row level security;

-- Profiles: a user sees and edits only their own safe fields.
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Organizations: members see their own organization; admins see all.
create policy organizations_select_member_or_admin
  on public.organizations
  for select
  to authenticated
  using (
    public.is_org_member(id)
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

-- Memberships: a user sees their own membership; admins see all.
create policy memberships_select_own_or_admin
  on public.memberships
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

-- Staff roles: a user sees their own capability; admins see all.
create policy staff_roles_select_own_or_admin
  on public.staff_roles
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_staff_role(array['ADMIN']::public.staff_role[])
  );

-- Remove Supabase's permissive defaults. No INSERT/UPDATE/DELETE policy is
-- defined for memberships, staff_roles, or organizations.
revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.organizations from public, anon, authenticated;
revoke all on table public.memberships from public, anon, authenticated;
revoke all on table public.staff_roles from public, anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (display_name, city) on table public.profiles to authenticated;

grant select on table public.organizations to authenticated;
grant select on table public.memberships to authenticated;
grant select on table public.staff_roles to authenticated;

grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update, delete on table public.organizations to service_role;
grant select, insert, update, delete on table public.memberships to service_role;
grant select, insert, update, delete on table public.staff_roles to service_role;

-- Helper functions are callable by signed-in users because RLS policies use
-- them. Trigger helpers are not exposed as RPCs.
revoke all on function public.is_org_member(uuid, public.membership_role[]) from public, anon;
revoke all on function public.has_staff_role(public.staff_role[]) from public, anon;
grant execute on function public.is_org_member(uuid, public.membership_role[]) to authenticated, service_role;
grant execute on function public.has_staff_role(public.staff_role[]) to authenticated, service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;
revoke all on function public.enforce_membership_role() from public, anon, authenticated, service_role;
revoke all on function public.set_updated_at() from public, anon, authenticated, service_role;
