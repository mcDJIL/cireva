-- Synthetic demo organizations for local/demo environments only.
-- Auth users, memberships, and staff roles are provisioned by
-- scripts/seed-auth.mjs with the service-role key; never by this SQL file.

insert into public.organizations (id, type, name, active, is_demo)
values
  ('00000000-0000-4000-8000-0000000000a1', 'BRAND', 'Brand Demo A', true, true),
  ('00000000-0000-4000-8000-0000000000a2', 'BRAND', 'Brand Demo B', true, true),
  ('00000000-0000-4000-8000-0000000000b1', 'PARTNER', 'Partner Demo A', true, true),
  ('00000000-0000-4000-8000-0000000000c1', 'PROCESSOR', 'Processor Demo A', true, true)
on conflict (id) do update
set
  type = excluded.type,
  name = excluded.name,
  active = excluded.active,
  is_demo = excluded.is_demo;
