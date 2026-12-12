import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const connectionString = process.env.TEST_DATABASE_URL;

if (!connectionString) {
  throw new Error("TEST_DATABASE_URL is required. Run npm run test:db.");
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const seedSql = readFileSync(path.join(repoRoot, "supabase/seed.sql"), "utf8");

const SEED = {
  brandA: "00000000-0000-4000-8000-0000000000a1",
  brandB: "00000000-0000-4000-8000-0000000000a2",
  partnerA: "00000000-0000-4000-8000-0000000000b1",
  pointDago: "30000000-0000-4000-8000-0000000000d1",
  pointKemang: "30000000-0000-4000-8000-0000000000d2",
  productA: "40000000-0000-4000-8000-000000000001",
  productASpare: "40000000-0000-4000-8000-000000000005",
  productB: "40000000-0000-4000-8000-000000000006",
  campaignA: "50000000-0000-4000-8000-0000000000e1",
  campaignB: "50000000-0000-4000-8000-0000000000e2",
  fundingA: "70000000-0000-4000-8000-0000000000f1",
};

const ids = {
  brandAUser: "10000000-0000-4000-8000-000000000011",
  brandBUser: "10000000-0000-4000-8000-000000000012",
  consumer: "10000000-0000-4000-8000-000000000013",
  partnerUser: "10000000-0000-4000-8000-000000000014",
  adminUser: "10000000-0000-4000-8000-000000000015",
};

let admin;

before(async () => {
  admin = new Client({ connectionString });
  await admin.connect();

  await admin.query(
    `insert into auth.users (id, email, raw_user_meta_data) values
       ($1, 'catalog.brand.a@cireva.test', '{"display_name":"Catalog Brand A"}'),
       ($2, 'catalog.brand.b@cireva.test', '{"display_name":"Catalog Brand B"}'),
       ($3, 'catalog.consumer@cireva.test', '{"display_name":"Catalog Consumer"}'),
       ($4, 'catalog.partner@cireva.test', '{"display_name":"Catalog Partner"}'),
       ($5, 'catalog.admin@cireva.test', '{"display_name":"Catalog Admin"}')`,
    [ids.brandAUser, ids.brandBUser, ids.consumer, ids.partnerUser, ids.adminUser],
  );

  await admin.query(
    `insert into public.memberships (user_id, org_id, role) values
       ($1, $2, 'BRAND'),
       ($3, $4, 'BRAND'),
       ($5, $6, 'PARTNER')`,
    [
      ids.brandAUser,
      SEED.brandA,
      ids.brandBUser,
      SEED.brandB,
      ids.partnerUser,
      SEED.partnerA,
    ],
  );

  await admin.query("insert into public.staff_roles (user_id, role) values ($1, 'ADMIN')", [
    ids.adminUser,
  ]);
});

after(async () => {
  await admin?.query("delete from auth.users where id = any($1::uuid[])", [
    [ids.brandAUser, ids.brandBUser, ids.consumer, ids.partnerUser, ids.adminUser],
  ]);
  await admin?.end();
});

async function withRole(role, userId, callback) {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(`set role ${role}`);
    if (userId) {
      await client.query("select set_config('request.jwt.claims', $1, false)", [
        JSON.stringify({ sub: userId, role }),
      ]);
    }
    return await callback(client);
  } finally {
    try {
      await client.query("reset role");
    } catch {
      // The connection may already be closed after an expected error.
    }
    await client.end();
  }
}

async function count(table, role = null, userId = null) {
  const result =
    role === null
      ? await admin.query(`select count(*)::int as count from public.${table}`)
      : await withRole(role, userId, (client) =>
          client.query(`select count(*)::int as count from public.${table}`),
        );
  return result.rows[0].count;
}

test("seed is idempotent and funding totals stay stable", async () => {
  const before = {
    products: await count("products"),
    points: await count("collection_points"),
    campaigns: await count("campaigns"),
    rates: await count("campaign_rates"),
    funding: await count("ledger_entries"),
  };

  assert.deepEqual(before, {
    products: 8,
    points: 2,
    campaigns: 2,
    rates: 5,
    funding: 2,
  });

  await admin.query(seedSql);
  await admin.query(seedSql);

  assert.deepEqual(
    {
      products: await count("products"),
      points: await count("collection_points"),
      campaigns: await count("campaigns"),
      rates: await count("campaign_rates"),
      funding: await count("ledger_entries"),
    },
    before,
  );

  const campaigns = await admin.query(
    "select id, funded_rp, committed_rp from public.campaigns order by id",
  );
  assert.deepEqual(
    campaigns.rows.map((row) => [row.id, Number(row.funded_rp), Number(row.committed_rp)]),
    [
      [SEED.campaignA, 100000, 0],
      [SEED.campaignB, 50000, 0],
    ],
  );

  const funding = await admin.query(
    "select coalesce(sum(amount_rp), 0)::bigint as total from public.ledger_entries where event_type = 'DEMO_FUNDING'",
  );
  assert.equal(Number(funding.rows[0].total), 150000);
});

test("funding reconciliation view matches the ledger for every campaign", async () => {
  const reconciliation = await withRole("authenticated", ids.adminUser, (client) =>
    client.query(
      "select campaign_id, funded_rp, ledger_funding_rp, committed_rp, available_rp, is_reconciled from public.campaign_funding_reconciliation order by campaign_id",
    ),
  );

  assert.equal(reconciliation.rows.length, 2);
  for (const row of reconciliation.rows) {
    assert.equal(row.is_reconciled, true);
    assert.equal(Number(row.funded_rp), Number(row.ledger_funding_rp));
    assert.equal(Number(row.available_rp), Number(row.funded_rp) - Number(row.committed_rp));
    assert.equal(Number(row.committed_rp), 0);
  }

  const brandScope = await withRole("authenticated", ids.brandAUser, (client) =>
    client.query("select campaign_id from public.campaign_funding_reconciliation"),
  );
  assert.deepEqual(
    brandScope.rows.map((row) => row.campaign_id),
    [SEED.campaignA],
  );
});

test("brand A sees the public catalog but only its own campaign, rates and funding", async () => {
  // Eligible SKUs of active brands are a public catalog, so brand A may read
  // brand B products; budgets, rates and funding stay scoped.
  const products = await withRole("authenticated", ids.brandAUser, (client) =>
    client.query("select id, brand_id, eligible from public.products"),
  );
  assert.equal(products.rows.length, 8);
  assert.ok(products.rows.every((row) => row.eligible === true));

  const campaigns = await withRole("authenticated", ids.brandAUser, (client) =>
    client.query("select id from public.campaigns"),
  );
  assert.deepEqual(
    campaigns.rows.map((row) => row.id),
    [SEED.campaignA],
  );

  const guessedCampaign = await withRole("authenticated", ids.brandAUser, (client) =>
    client.query("select id from public.campaigns where id = $1", [SEED.campaignB]),
  );
  assert.equal(guessedCampaign.rows.length, 0);

  const rates = await withRole("authenticated", ids.brandAUser, (client) =>
    client.query("select campaign_id from public.campaign_rates"),
  );
  assert.equal(rates.rows.length, 3);
  assert.ok(rates.rows.every((row) => row.campaign_id === SEED.campaignA));

  const otherRates = await withRole("authenticated", ids.brandAUser, (client) =>
    client.query("select id from public.campaign_rates where product_id = $1", [SEED.productB]),
  );
  assert.equal(otherRates.rows.length, 0);

  const ledger = await withRole("authenticated", ids.brandAUser, (client) =>
    client.query("select campaign_id from public.ledger_entries"),
  );
  assert.deepEqual(
    ledger.rows.map((row) => row.campaign_id),
    [SEED.campaignA],
  );
});

test("brand B sees only its own campaign, rates and funding", async () => {
  const campaigns = await withRole("authenticated", ids.brandBUser, (client) =>
    client.query("select id from public.campaigns"),
  );
  assert.deepEqual(
    campaigns.rows.map((row) => row.id),
    [SEED.campaignB],
  );

  const rates = await withRole("authenticated", ids.brandBUser, (client) =>
    client.query("select campaign_id from public.campaign_rates"),
  );
  assert.equal(rates.rows.length, 2);

  const ledger = await withRole("authenticated", ids.brandBUser, (client) =>
    client.query("select campaign_id from public.ledger_entries"),
  );
  assert.deepEqual(
    ledger.rows.map((row) => row.campaign_id),
    [SEED.campaignB],
  );
});

test("guests and consumers get the public catalog but no rates or budgets", async () => {
  const catalog = await withRole("anon", null, (client) =>
    client.query("select id, brand_name from public.catalog_products order by sku"),
  );
  assert.equal(catalog.rows.length, 8);
  assert.ok(catalog.rows.every((row) => typeof row.brand_name === "string"));

  const points = await withRole("anon", null, (client) =>
    client.query("select id, is_demo from public.collection_points"),
  );
  assert.equal(points.rows.length, 2);

  await assert.rejects(
    withRole("anon", null, (client) => client.query("select * from public.products")),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("anon", null, (client) => client.query("select * from public.campaign_rates")),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("anon", null, (client) => client.query("select * from public.campaigns")),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("anon", null, (client) => client.query("select * from public.ledger_entries")),
    (error) => error.code === "42501",
  );

  const consumerCampaigns = await count("campaigns", "authenticated", ids.consumer);
  assert.equal(consumerCampaigns, 0);

  const consumerRates = await count("campaign_rates", "authenticated", ids.consumer);
  assert.equal(consumerRates, 0);

  const consumerLedger = await count("ledger_entries", "authenticated", ids.consumer);
  assert.equal(consumerLedger, 0);

  const consumerProducts = await count("products", "authenticated", ids.consumer);
  assert.equal(consumerProducts, 8);

  await assert.rejects(
    withRole("authenticated", ids.consumer, (client) =>
      client.query(
        "insert into public.ledger_entries (campaign_id, event_type, amount_rp, direction, event_key) values ($1, 'DEMO_FUNDING', 1000, 'CREDIT', 'funding:forged:1')",
        [SEED.campaignA],
      ),
    ),
    (error) => error.code === "42501",
  );
});

test("ineligible SKUs stay out of the public catalog", async () => {
  const hiddenId = "40000000-0000-4000-8000-000000000099";

  await withRole("service_role", null, (client) =>
    client.query(
      `insert into public.products (id, brand_id, sku, name, form, material_category, material_catalog, reference_weight_g, eligible)
       values ($1, $2, 'BR-A-HIDDEN', 'SKU Tidak Aktif', 'botol', 'PET', '{"category":"PET"}', 30, false)`,
      [hiddenId, SEED.brandA],
    ),
  );

  try {
    const catalog = await count("catalog_products", "anon");
    assert.equal(catalog, 8);

    // Brand A sees its own ineligible SKU; brand B never sees it.
    const brandAProducts = await count("products", "authenticated", ids.brandAUser);
    assert.equal(brandAProducts, 9);

    const brandBProducts = await count("products", "authenticated", ids.brandBUser);
    assert.equal(brandBProducts, 8);
  } finally {
    await withRole("service_role", null, (client) =>
      client.query("delete from public.products where id = $1", [hiddenId]),
    );
  }
});

test("point assignments require partner membership and stay scoped", async () => {
  await assert.rejects(
    withRole("service_role", null, (client) =>
      client.query("insert into public.point_assignments (user_id, point_id) values ($1, $2)", [
        ids.brandAUser,
        SEED.pointDago,
      ]),
    ),
    (error) => error.code === "23514" && /POINT_ASSIGNMENT_REQUIRES_PARTNER/.test(error.message),
  );

  await withRole("service_role", null, (client) =>
    client.query(
      `insert into public.point_assignments (user_id, point_id) values ($1, $2), ($1, $3)
       on conflict (user_id, point_id) do nothing`,
      [ids.partnerUser, SEED.pointDago, SEED.pointKemang],
    ),
  );

  const partnerAssignments = await count("point_assignments", "authenticated", ids.partnerUser);
  assert.equal(partnerAssignments, 2);

  const brandAssignments = await count("point_assignments", "authenticated", ids.brandAUser);
  assert.equal(brandAssignments, 0);

  const consumerAssignments = await count("point_assignments", "authenticated", ids.consumer);
  assert.equal(consumerAssignments, 0);
});

test("rate versions are immutable, brand-scoped and non-overlapping", async () => {
  const rateId = "60000000-0000-4000-8000-000000000099";

  const insertRate = (id, version, effectiveAt, endsAt, productId = SEED.productASpare) =>
    withRole("service_role", null, (client) =>
      client.query(
        `insert into public.campaign_rates
           (id, campaign_id, product_id, version, points_award, consumer_cost_rp, partner_fee_rp, processor_fee_rp, platform_fee_rp, effective_at, ends_at)
         values ($1, $2, $3, $4, 40, 400, 300, 200, 100, $5, $6)`,
        [id, SEED.campaignA, productId, version, effectiveAt, endsAt],
      ),
    );

  await insertRate(rateId, 1, "2027-01-01T00:00:00Z", null);

  await assert.rejects(
    insertRate("60000000-0000-4000-8000-00000000009b", 2, "2027-01-01T00:00:00Z", null),
    (error) => error.code === "23514" && /RATE_OVERLAP/.test(error.message),
  );

  await assert.rejects(
    insertRate(
      "60000000-0000-4000-8000-00000000009c",
      2,
      "2027-01-01T00:00:00Z",
      null,
      SEED.productB,
    ),
    (error) => error.code === "23514" && /RATE_BRAND_MISMATCH/.test(error.message),
  );

  await assert.rejects(
    withRole("service_role", null, (client) =>
      client.query("update public.campaign_rates set points_award = 99 where id = $1", [rateId]),
    ),
    (error) => error.code === "23514" && /RATE_IMMUTABLE/.test(error.message),
  );

  await withRole("service_role", null, (client) =>
    client.query("update public.campaign_rates set ends_at = $1 where id = $2", [
      "2027-02-01T00:00:00Z",
      rateId,
    ]),
  );

  await insertRate("60000000-0000-4000-8000-00000000009d", 2, "2027-02-01T00:00:00Z", null);

  await assert.rejects(
    insertRate("60000000-0000-4000-8000-00000000009a", 1, "2026-01-01T00:00:00Z", "2026-12-01T00:00:00Z"),
    (error) => error.code === "23505",
  );

  const brandRates = await count("campaign_rates", "authenticated", ids.brandAUser);
  assert.equal(brandRates, 5);

  await assert.rejects(
    withRole("service_role", null, (client) =>
      client.query("delete from public.campaign_rates where id = $1", [rateId]),
    ),
    (error) => error.code === "23514" && /RATE_IMMUTABLE/.test(error.message),
  );

  await assert.rejects(
    withRole("authenticated", ids.brandAUser, (client) =>
      client.query(
        "insert into public.campaign_rates (campaign_id, product_id, version, points_award, consumer_cost_rp, partner_fee_rp, processor_fee_rp, platform_fee_rp, effective_at) values ($1, $2, 3, 10, 100, 50, 40, 10, '2027-03-01T00:00:00Z')",
        [SEED.campaignA, SEED.productASpare],
      ),
    ),
    (error) => error.code === "42501",
  );
});

test("ledger is append-only and funding stays reconciled", async () => {
  await assert.rejects(
    withRole("service_role", null, (client) =>
      client.query("update public.ledger_entries set amount_rp = 1 where id = $1", [
        SEED.fundingA,
      ]),
    ),
    (error) => error.code === "23514" && /LEDGER_APPEND_ONLY/.test(error.message),
  );

  await assert.rejects(
    withRole("service_role", null, (client) =>
      client.query("delete from public.ledger_entries where id = $1", [SEED.fundingA]),
    ),
    (error) => error.code === "23514" && /LEDGER_APPEND_ONLY/.test(error.message),
  );

  const invalidFunding = [
    {
      sql: "insert into public.ledger_entries (campaign_id, event_type, amount_rp, direction, event_key) values ($1, 'DEMO_FUNDING', 0, 'CREDIT', 'funding:invalid:zero')",
      params: [SEED.campaignA],
    },
    {
      sql: "insert into public.ledger_entries (campaign_id, event_type, amount_points, amount_rp, direction, event_key) values ($1, 'DEMO_FUNDING', 10, 100, 'CREDIT', 'funding:invalid:points')",
      params: [SEED.campaignA],
    },
    {
      sql: "insert into public.ledger_entries (campaign_id, event_type, amount_rp, direction, event_key) values ($1, 'DEMO_FUNDING', 100, 'DEBIT', 'funding:invalid:debit')",
      params: [SEED.campaignA],
    },
    {
      sql: "insert into public.ledger_entries (campaign_id, event_type, amount_rp, direction, event_key) values (null, 'DEMO_FUNDING', 100, 'CREDIT', 'funding:invalid:campaign')",
      params: [],
    },
  ];

  for (const { sql, params } of invalidFunding) {
    await assert.rejects(
      withRole("service_role", null, (client) => client.query(sql, params)),
      (error) => error.code === "23514" && /FUNDING_ENTRY_INVALID/.test(error.message),
    );
  }

  await withRole("service_role", null, (client) =>
    client.query(
      "insert into public.ledger_entries (campaign_id, event_type, amount_rp, direction, event_key) values ($1, 'DEMO_FUNDING', 5000, 'CREDIT', 'funding:test:extra')",
      [SEED.campaignA],
    ),
  );

  const reconciliation = await admin.query(
    "select funded_rp, ledger_funding_rp, is_reconciled from public.campaign_funding_reconciliation where campaign_id = $1",
    [SEED.campaignA],
  );
  assert.equal(Number(reconciliation.rows[0].funded_rp), 105000);
  assert.equal(Number(reconciliation.rows[0].ledger_funding_rp), 105000);
  assert.equal(reconciliation.rows[0].is_reconciled, true);

  await assert.rejects(
    withRole("service_role", null, (client) =>
      client.query("update public.campaigns set committed_rp = 200000 where id = $1", [
        SEED.campaignA,
      ]),
    ),
    (error) => error.code === "23514",
  );
});
