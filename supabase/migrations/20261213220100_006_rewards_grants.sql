-- 006 follow-up: restore service_role read access for protected seeders/admin tooling.
-- The rewards tables are default-deny; only consumer sessions select through RLS.
-- This grants service_role (protected, not exposed to clients) read-only access.
grant select on public.rewards, public.reward_redemptions to authenticated, service_role;
