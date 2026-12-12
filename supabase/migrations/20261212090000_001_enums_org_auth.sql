-- 001 — enums, organizations, memberships, staff roles, profiles.
-- Baseline: schema database dan task T04.
-- Authorization writes are intentionally service-role only; see 002.

create type public.org_type as enum ('BRAND', 'PARTNER', 'PROCESSOR');
create type public.membership_role as enum ('BRAND', 'PARTNER', 'PROCESSOR');
create type public.staff_role as enum ('REVIEWER', 'ADMIN');

comment on type public.org_type is 'Organization category; membership role must match.';
comment on type public.membership_role is 'Role inside an organization; must match organization type.';
comment on type public.staff_role is 'Internal staff capability; provisioned only by trusted admin tooling.';

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  city text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(btrim(display_name)) between 1 and 80),
  constraint profiles_city_len check (city is null or char_length(btrim(city)) between 1 and 80)
);

comment on table public.profiles is 'Safe public profile fields. Role data never lives here.';

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  type public.org_type not null,
  name text not null,
  active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_name_len check (char_length(btrim(name)) between 1 and 120)
);

comment on table public.organizations is 'Brand, collection partner, or processor organization.';

create table public.memberships (
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete restrict,
  role public.membership_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, org_id)
);

comment on table public.memberships is 'Organization membership. One role per organization; never self-granted.';

create table public.staff_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.staff_role not null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

comment on table public.staff_roles is 'Internal reviewer/admin capability. Provisioned by trusted admin tooling only.';

create index memberships_org_id_idx on public.memberships (org_id);
create index staff_roles_role_idx on public.staff_roles (role);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger organizations_set_updated_at
before update on public.organizations
for each row execute function public.set_updated_at();

-- Creates the safe profile for every new auth user. It deliberately ignores
-- any role-like metadata: privileged roles are provisioned separately.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  requested_name text;
  requested_city text;
begin
  requested_name := nullif(btrim(new.raw_user_meta_data ->> 'display_name'), '');
  requested_city := nullif(btrim(new.raw_user_meta_data ->> 'city'), '');

  insert into public.profiles (id, display_name, city)
  values (
    new.id,
    coalesce(
      left(requested_name, 80),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Pengguna Cireva'
    ),
    left(requested_city, 80)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- A membership role must match the organization type. This blocks a BRAND
-- membership being attached to a PARTNER organization even via service role.
create or replace function public.enforce_membership_role()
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
  where o.id = new.org_id;

  if target_type is null then
    raise exception using errcode = '23503', message = 'ORG_NOT_FOUND';
  end if;

  if target_type::text <> new.role::text then
    raise exception using errcode = '23514', message = 'ROLE_ORG_MISMATCH';
  end if;

  return new;
end;
$$;

create trigger memberships_enforce_role
before insert or update on public.memberships
for each row execute function public.enforce_membership_role();

-- Security-definer helpers avoid recursive RLS on memberships/organizations.
create or replace function public.is_org_member(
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

create or replace function public.has_staff_role(
  allowed_roles public.staff_role[]
)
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
