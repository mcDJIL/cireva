-- Synthetic demo organizations for local/demo environments only.
-- Auth users, memberships, and staff roles are provisioned by
-- scripts/seed-auth.mjs with the service-role key; never by this SQL file.
--
-- T05 catalog seed: fictional SKUs, two demo points, one active campaign per
-- demo brand, one immutable rate version per SKU, and DEMO_FUNDING entries that
-- maintain campaigns.funded_rp. Re-running this file is idempotent: rates and
-- funding rows are never updated, so totals cannot double count.

insert into public.organizations (id, type, name, active, is_demo)
values
  ('00000000-0000-4000-8000-0000000000a1', 'BRAND', 'Brand Demo A', true, true),
  ('00000000-0000-4000-8000-0000000000a2', 'BRAND', 'Brand Demo B', true, true),
  ('00000000-0000-4000-8000-0000000000b1', 'PARTNER', 'Partner Demo A', true, true),
  ('00000000-0000-4000-8000-0000000000c1', 'PARTNER', 'Mitra Pengolahan Demo A', true, true)
on conflict (id) do update
set
  type = excluded.type,
  name = excluded.name,
  active = excluded.active,
  is_demo = excluded.is_demo;

insert into public.collection_points (id, partner_id, name, address, active, is_demo)
values
  (
    '30000000-0000-4000-8000-0000000000d1',
    '00000000-0000-4000-8000-0000000000b1',
    'Drop Point Dago',
    'Jl. Ir. H. Juanda No. 100, Bandung',
    true,
    true
  ),
  (
    '30000000-0000-4000-8000-0000000000d2',
    '00000000-0000-4000-8000-0000000000b1',
    'Drop Point Kemang',
    'Jl. Kemang Raya No. 20, Jakarta Selatan',
    true,
    true
  )
on conflict (id) do update
set
  partner_id = excluded.partner_id,
  name = excluded.name,
  address = excluded.address,
  active = excluded.active,
  is_demo = excluded.is_demo;

insert into public.products (
  id,
  brand_id,
  sku,
  name,
  form,
  material_category,
  material_catalog,
  reference_weight_g,
  eligible
)
values
  (
    '40000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-0000000000a1',
    'BR-A-SRM30',
    'Serum Bening 30 ml',
    'botol tetes',
    'GLASS',
    '{"category":"GLASS","components":["botol","pipet"],"source":"catalog"}',
    60,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-0000000000a1',
    'BR-A-CRM50',
    'Krim Lembap 50 ml',
    'jar',
    'PET',
    '{"category":"PET","components":["jar","tutup"],"source":"catalog"}',
    45,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '00000000-0000-4000-8000-0000000000a1',
    'BR-A-TNR100',
    'Toner Segar 100 ml',
    'botol',
    'HDPE',
    '{"category":"HDPE","components":["botol","tutup"],"source":"catalog"}',
    35,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000004',
    '00000000-0000-4000-8000-0000000000a1',
    'BR-A-CLN150',
    'Pembersih Wajah 150 ml',
    'tube',
    'PP',
    '{"category":"PP","components":["tube","tutup"],"source":"catalog"}',
    40,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000005',
    '00000000-0000-4000-8000-0000000000a1',
    'BR-A-MSK75',
    'Masker Tidur 75 ml',
    'jar',
    'MIXED',
    '{"category":"MIXED","components":["jar","tutup","segel"],"source":"catalog"}',
    55,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000006',
    '00000000-0000-4000-8000-0000000000a2',
    'BR-B-SRM30',
    'Serum Ringan 30 ml',
    'botol tetes',
    'GLASS',
    '{"category":"GLASS","components":["botol","pipet"],"source":"catalog"}',
    58,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000007',
    '00000000-0000-4000-8000-0000000000a2',
    'BR-B-LTN100',
    'Losion Tubuh 100 ml',
    'botol',
    'PET',
    '{"category":"PET","components":["botol","pompa"],"source":"catalog"}',
    48,
    true
  ),
  (
    '40000000-0000-4000-8000-000000000008',
    '00000000-0000-4000-8000-0000000000a2',
    'BR-B-SCR50',
    'Scrub Wajah 50 ml',
    'tube',
    'HDPE',
    '{"category":"HDPE","components":["tube","tutup"],"source":"catalog"}',
    38,
    true
  )
on conflict (id) do update
set
  brand_id = excluded.brand_id,
  sku = excluded.sku,
  name = excluded.name,
  form = excluded.form,
  material_category = excluded.material_category,
  material_catalog = excluded.material_catalog,
  reference_weight_g = excluded.reference_weight_g,
  eligible = excluded.eligible;

-- Campaign budgets start at zero; funded_rp is derived from DEMO_FUNDING.
-- Re-running must never reset funded/committed balances.
insert into public.campaigns (id, brand_id, name, status, funded_rp, committed_rp, version)
values
  (
    '50000000-0000-4000-8000-0000000000e1',
    '00000000-0000-4000-8000-0000000000a1',
    'Kampanye Demo Brand A',
    'ACTIVE',
    0,
    0,
    1
  ),
  (
    '50000000-0000-4000-8000-0000000000e2',
    '00000000-0000-4000-8000-0000000000a2',
    'Kampanye Demo Brand B',
    'ACTIVE',
    0,
    0,
    1
  )
on conflict (id) do nothing;

-- Tarif contoh: 40 poin, Rp400 konsumen + Rp300 mitra + Rp200 pengolah +
-- Rp100 platform = Rp1.000 komitmen demo per item.
insert into public.campaign_rates (
  id,
  campaign_id,
  product_id,
  version,
  points_award,
  consumer_cost_rp,
  partner_fee_rp,
  processor_fee_rp,
  platform_fee_rp,
  effective_at
)
values
  (
    '60000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-0000000000e1',
    '40000000-0000-4000-8000-000000000001',
    1,
    40,
    400,
    300,
    200,
    100,
    '2026-12-01T00:00:00+00:00'
  ),
  (
    '60000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-0000000000e1',
    '40000000-0000-4000-8000-000000000002',
    1,
    40,
    400,
    300,
    200,
    100,
    '2026-12-01T00:00:00+00:00'
  ),
  (
    '60000000-0000-4000-8000-000000000003',
    '50000000-0000-4000-8000-0000000000e1',
    '40000000-0000-4000-8000-000000000003',
    1,
    40,
    400,
    300,
    200,
    100,
    '2026-12-01T00:00:00+00:00'
  ),
  (
    '60000000-0000-4000-8000-000000000004',
    '50000000-0000-4000-8000-0000000000e2',
    '40000000-0000-4000-8000-000000000006',
    1,
    40,
    400,
    300,
    200,
    100,
    '2026-12-01T00:00:00+00:00'
  ),
  (
    '60000000-0000-4000-8000-000000000005',
    '50000000-0000-4000-8000-0000000000e2',
    '40000000-0000-4000-8000-000000000007',
    1,
    40,
    400,
    300,
    200,
    100,
    '2026-12-01T00:00:00+00:00'
  )
on conflict (campaign_id, product_id, version) do nothing;

-- Funding ledger: seeded once per campaign. The event_key unique constraint
-- plus the insert trigger keep funded_rp equal to SUM(DEMO_FUNDING).
insert into public.ledger_entries (
  id,
  campaign_id,
  event_type,
  amount_points,
  amount_rp,
  direction,
  event_key
)
values
  (
    '70000000-0000-4000-8000-0000000000f1',
    '50000000-0000-4000-8000-0000000000e1',
    'DEMO_FUNDING',
    0,
    100000,
    'CREDIT',
    'funding:seed:brand-a:2026-12'
  ),
  (
    '70000000-0000-4000-8000-0000000000f2',
    '50000000-0000-4000-8000-0000000000e2',
    'DEMO_FUNDING',
    0,
    50000,
    'CREDIT',
    'funding:seed:brand-b:2026-12'
  )
on conflict (event_key) do nothing;
