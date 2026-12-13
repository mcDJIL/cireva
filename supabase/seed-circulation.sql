-- Demo circulation fixtures for the brand dashboard (P1 UI integration).
-- Synthetic, explicitly labeled demo data: claims -> verifications -> ledger ->
-- batches -> recovery events, all within the last 30 days, Brand Demo A scope.
-- Idempotent: fixed UUIDs + unique demo event keys + ON CONFLICT DO NOTHING.
-- Run as the database owner (service context), e.g. via `supabase db execute`:
--   npx supabase db execute --remote --file supabase/seed-circulation.sql
-- NEVER points at production users beyond the seeded demo accounts.

-- 6 accepted claims: 3x GLASS (60 g each) and 3x HDPE (45 g each).
with consumer as (select id from auth.users where email = 'konsumen@cireva.test' limit 1),
claims as (
  insert into public.claims (id, consumer_id, point_id, product_id, campaign_rate_id, rate_snapshot, status, expires_at, is_demo, created_at, updated_at)
  select
    c.id, consumer.id, c.point_id, c.product_id, r.id,
    jsonb_build_object('rate_id', r.id, 'rate_version', r.version, 'campaign_id', r.campaign_id, 'product_id', c.product_id,
      'points_award', r.points_award, 'consumer_cost_rp', r.consumer_cost_rp, 'partner_fee_rp', r.partner_fee_rp,
      'processor_fee_rp', r.processor_fee_rp, 'platform_fee_rp', r.platform_fee_rp),
    'COLLECTED', now() + interval '20 days', true, c.created_at, c.created_at
  from (values
    ('60000000-0000-4000-8000-000000000001'::uuid, '30000000-0000-4000-8000-0000000000d1'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, now() - interval '24 days'),
    ('60000000-0000-4000-8000-000000000002'::uuid, '30000000-0000-4000-8000-0000000000d2'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, now() - interval '23 days'),
    ('60000000-0000-4000-8000-000000000003'::uuid, '30000000-0000-4000-8000-0000000000d1'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, now() - interval '22 days'),
    ('60000000-0000-4000-8000-000000000004'::uuid, '30000000-0000-4000-8000-0000000000d1'::uuid, '40000000-0000-4000-8000-000000000003'::uuid, now() - interval '20 days'),
    ('60000000-0000-4000-8000-000000000005'::uuid, '30000000-0000-4000-8000-0000000000d2'::uuid, '40000000-0000-4000-8000-000000000003'::uuid, now() - interval '19 days'),
    ('60000000-0000-4000-8000-000000000006'::uuid, '30000000-0000-4000-8000-0000000000d1'::uuid, '40000000-0000-4000-8000-000000000003'::uuid, now() - interval '18 days')
  ) as c(id, point_id, product_id, created_at)
  join consumer on true
  join public.products p on p.id = c.product_id
  join public.campaign_rates r on r.product_id = c.product_id and r.version = 1
  on conflict (id) do nothing
  returning id, created_at, product_id
)
select count(*) as claims_seeded from claims;

-- Partner verifications (ACCEPTED) matching each claim's reference weights.
insert into public.verifications (claim_id, partner_user_id, point_id, result, measured_weight_g, material_confirmed, physical_checked, verified_at)
select
  c.id,
  (select u.id from auth.users u where u.email = 'partner.a@cireva.test' limit 1),
  c.point_id, 'ACCEPTED',
  case c.product_id when '40000000-0000-4000-8000-000000000001' then 60 when '40000000-0000-4000-8000-000000000003' then 45 else 40 end,
  (select p.material_category from public.products p where p.id = c.product_id),
  true,
  c.created_at + interval '2 hours'
from public.claims c
where c.id between '60000000-0000-4000-8000-000000000001' and '60000000-0000-4000-8000-000000000006'
  and not exists (select 1 from public.verifications v where v.claim_id = c.id)
on conflict (claim_id) do nothing;

-- Five acceptance ledger entries per claim (same keys/shape as the T12 RPC).
insert into public.ledger_entries (claim_id, campaign_id, beneficiary_user_id, beneficiary_org_id, event_type, amount_points, amount_rp, direction, event_key)
select
  c.id, (select r.campaign_id from public.campaign_rates r where r.id = c.campaign_rate_id), v.partner_user_id, null, 'CONSUMER_POINTS_CREDIT', 40, 0, 'CREDIT', 'demo_circ_seed:claim:'||c.id||':points'
from public.claims c join public.verifications v on v.claim_id = c.id
where c.id between '60000000-0000-4000-8000-000000000001' and '60000000-0000-4000-8000-000000000006'
  and not exists (select 1 from public.ledger_entries l where l.event_key = 'demo_circ_seed:claim:'||c.id||':points')
on conflict (event_key) do nothing;

insert into public.ledger_entries (claim_id, campaign_id, beneficiary_user_id, event_type, amount_points, amount_rp, direction, event_key)
select c.id, (select r.campaign_id from public.campaign_rates r where r.id = c.campaign_rate_id), c.consumer_id, 'CONSUMER_COST_EARNED', 0, 400, 'CREDIT', 'demo_circ_seed:claim:'||c.id||':consumer_cost'
from public.claims c where c.id between '60000000-0000-4000-8000-000000000001' and '60000000-0000-4000-8000-000000000006'
  and not exists (select 1 from public.ledger_entries l where l.event_key = 'demo_circ_seed:claim:'||c.id||':consumer_cost')
on conflict (event_key) do nothing;

insert into public.ledger_entries (claim_id, campaign_id, beneficiary_org_id, event_type, amount_points, amount_rp, direction, event_key)
select c.id, (select r.campaign_id from public.campaign_rates r where r.id = c.campaign_rate_id), (select id from public.organizations where id = '00000000-0000-4000-8000-0000000000b1'), 'PARTNER_FEE_EARNED', 0, 300, 'CREDIT', 'demo_circ_seed:claim:'||c.id||':partner'
from public.claims c where c.id between '60000000-0000-4000-8000-000000000001' and '60000000-0000-4000-8000-000000000006'
  and not exists (select 1 from public.ledger_entries l where l.event_key = 'demo_circ_seed:claim:'||c.id||':partner')
on conflict (event_key) do nothing;

insert into public.ledger_entries (claim_id, campaign_id, event_type, amount_points, amount_rp, direction, event_key)
select c.id, (select r.campaign_id from public.campaign_rates r where r.id = c.campaign_rate_id), 'PROCESSOR_FEE_RESERVED', 0, 200, 'CREDIT', 'demo_circ_seed:claim:'||c.id||':processor_reserve'
from public.claims c where c.id between '60000000-0000-4000-8000-000000000001' and '60000000-0000-4000-8000-000000000006'
  and not exists (select 1 from public.ledger_entries l where l.event_key = 'demo_circ_seed:claim:'||c.id||':processor_reserve')
on conflict (event_key) do nothing;

insert into public.ledger_entries (claim_id, campaign_id, event_type, amount_points, amount_rp, direction, event_key)
select c.id, (select r.campaign_id from public.campaign_rates r where r.id = c.campaign_rate_id), 'PLATFORM_FEE_EARNED', 0, 100, 'CREDIT', 'demo_circ_seed:claim:'||c.id||':platform'
from public.claims c where c.id between '60000000-0000-4000-8000-000000000001' and '60000000-0000-4000-8000-000000000006'
  and not exists (select 1 from public.ledger_entries l where l.event_key = 'demo_circ_seed:claim:'||c.id||':platform')
on conflict (event_key) do nothing;

-- Two closed batches: GLASS fully recovered (180/180 g), HDPE partially (90/135 g).
insert into public.batches (id, brand_id, partner_id, processor_id, material_category, status, dispatched_at, received_at, closed_at, is_demo, created_at)
values
  ('61000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000c1', 'GLASS', 'RECOVERED',
    now() - interval '21 days', now() - interval '20 days', now() - interval '19 days', true, now() - interval '22 days'),
  ('61000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000c1', 'HDPE', 'PARTIALLY_RECOVERED',
    now() - interval '17 days', now() - interval '16 days', now() - interval '15 days', true, now() - interval '18 days')
on conflict (id) do nothing;

insert into public.batch_items (batch_id, claim_id)
values
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001'),
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002'),
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003'),
  ('61000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000004'),
  ('61000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000005'),
  ('61000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000006')
on conflict do nothing;

insert into public.recovery_evidence (id, batch_id, processor_user_id, private_path, sha256, created_at)
values
  ('62000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001',
    (select u.id from auth.users u where u.email = 'processor.a@cireva.test' limit 1),
    'demo/seed/batch-glass-receipt.webp', repeat('a', 64), now() - interval '20 days'),
  ('62000000-0000-4000-8000-000000000002', '61000000-0000-4000-8000-000000000002',
    (select u.id from auth.users u where u.email = 'processor.a@cireva.test' limit 1),
    'demo/seed/batch-hdpe-receipt.webp', repeat('b', 64), now() - interval '16 days'),
  ('62000000-0000-4000-8000-000000000003', '61000000-0000-4000-8000-000000000002',
    (select u.id from auth.users u where u.email = 'processor.a@cireva.test' limit 1),
    'demo/seed/batch-hdpe-outcome.webp', repeat('c', 64), now() - interval '15 days')
on conflict (id) do nothing;

insert into public.recovery_events (batch_id, processor_user_id, event_type, received_weight_g, recovered_weight_g, residual_weight_g, evidence_id, evidence_path, recorded_at)
values
  ('61000000-0000-4000-8000-000000000001', (select u.id from auth.users u where u.email = 'processor.a@cireva.test' limit 1),
    'RECEIPT', 180, null, null, '62000000-0000-4000-8000-000000000001', 'demo/seed/batch-glass-receipt.webp', now() - interval '20 days'),
  ('61000000-0000-4000-8000-000000000001', (select u.id from auth.users u where u.email = 'processor.a@cireva.test' limit 1),
    'OUTCOME', null, 180, 0, '62000000-0000-4000-8000-000000000001', 'demo/seed/batch-glass-receipt.webp', now() - interval '19 days'),
  ('61000000-0000-4000-8000-000000000002', (select u.id from auth.users u where u.email = 'processor.a@cireva.test' limit 1),
    'RECEIPT', 135, null, null, '62000000-0000-4000-8000-000000000002', 'demo/seed/batch-hdpe-receipt.webp', now() - interval '16 days'),
  ('61000000-0000-4000-8000-000000000002', (select u.id from auth.users u where u.email = 'processor.a@cireva.test' limit 1),
    'OUTCOME', null, 90, 45, '62000000-0000-4000-8000-000000000003', 'demo/seed/batch-hdpe-outcome.webp', now() - interval '15 days')
on conflict (batch_id, event_type) do nothing;
