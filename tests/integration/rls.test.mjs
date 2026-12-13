import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";

const { Client } = pg;
const connectionString = process.env.TEST_DATABASE_URL;

if (!connectionString) {
  throw new Error("TEST_DATABASE_URL is required. Run npm run test:db.");
}

const ids = {
  consumer: "10000000-0000-4000-8000-000000000001",
  brandA: "10000000-0000-4000-8000-000000000002",
  brandB: "10000000-0000-4000-8000-000000000003",
  partnerA: "10000000-0000-4000-8000-000000000004",
  processorA: "10000000-0000-4000-8000-000000000005",
  admin: "10000000-0000-4000-8000-000000000006",
  processingB: "10000000-0000-4000-8000-000000000007",
  orgA: "20000000-0000-4000-8000-000000000001",
  orgB: "20000000-0000-4000-8000-000000000002",
  orgPartner: "20000000-0000-4000-8000-000000000003",
  orgProcessor: "20000000-0000-4000-8000-000000000004",
};

let admin;

before(async () => {
  admin = new Client({ connectionString });
  await admin.connect();

  await admin.query(
    `insert into auth.users (id, email, raw_user_meta_data) values
       ($1, 'consumer@cireva.test', '{"display_name":"Konsumen Demo","city":"Bandung"}'),
       ($2, 'brand.a@cireva.test', '{"display_name":"Brand A User","city":"Jakarta"}'),
       ($3, 'brand.b@cireva.test', '{"display_name":"Brand B User","city":"Surabaya"}'),
       ($4, 'partner.a@cireva.test', '{"display_name":"Partner A User","city":"Bandung"}'),
       ($5, 'processor.a@cireva.test', '{"display_name":"Processor A User","city":"Bekasi"}'),
       ($6, 'admin@cireva.test', '{"display_name":"Admin Demo"}'),
       ($7, 'processing.b@cireva.test', '{"display_name":"Processing Partner B User"}')`,
    [
      ids.consumer,
      ids.brandA,
      ids.brandB,
      ids.partnerA,
      ids.processorA,
      ids.admin,
      ids.processingB,
    ],
  );

  await admin.query(
    `insert into public.organizations (id, type, name, is_demo) values
       ($1, 'BRAND', 'Brand Demo A', true),
       ($2, 'BRAND', 'Brand Demo B', true),
       ($3, 'PARTNER', 'Partner Demo A', true),
       ($4, 'PARTNER', 'Mitra Pengolahan Demo A', true)`,
    [ids.orgA, ids.orgB, ids.orgPartner, ids.orgProcessor],
  );

  await admin.query(
    `insert into public.memberships (user_id, org_id, role) values
       ($1, $2, 'BRAND'),
       ($3, $4, 'BRAND'),
       ($5, $6, 'PARTNER'),
       ($7, $8, 'PARTNER')`,
    [
      ids.brandA,
      ids.orgA,
      ids.brandB,
      ids.orgB,
      ids.partnerA,
      ids.orgPartner,
      ids.processorA,
      ids.orgProcessor,
    ],
  );

  await admin.query(
    `insert into public.staff_roles (user_id, role) values ($1, 'ADMIN')`,
    [ids.admin],
  );
});

after(async () => {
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

test("auth trigger creates safe profiles and does not create memberships", async () => {
  const profiles = await admin.query(
    "select id, display_name, city from public.profiles where id = any($1::uuid[]) order by id",
    [[ids.consumer, ids.brandA]],
  );

  assert.equal(profiles.rows.length, 2);
  const consumer = profiles.rows.find((row) => row.id === ids.consumer);
  assert.equal(consumer.display_name, "Konsumen Demo");
  assert.equal(consumer.city, "Bandung");

  const memberships = await admin.query(
    "select count(*)::int as count from public.memberships where user_id = $1",
    [ids.consumer],
  );
  assert.equal(memberships.rows[0].count, 0);
});

test("brand A sees only its own organization and membership", async () => {
  const organizations = await withRole("authenticated", ids.brandA, (client) =>
    client.query("select id from public.organizations order by id"),
  );
  assert.deepEqual(
    organizations.rows.map((row) => row.id),
    [ids.orgA],
  );

  const memberships = await withRole("authenticated", ids.brandA, (client) =>
    client.query("select org_id, role from public.memberships"),
  );
  assert.deepEqual(memberships.rows, [{ org_id: ids.orgA, role: "BRAND" }]);
});

test("brand A cannot read brand B through a guessed id", async () => {
  const organizations = await withRole("authenticated", ids.brandA, (client) =>
    client.query("select id from public.organizations where id = $1", [ids.orgB]),
  );
  assert.equal(organizations.rows.length, 0);
});

test("consumer sees only their own profile and no organization data", async () => {
  const organizations = await withRole("authenticated", ids.consumer, (client) =>
    client.query("select id from public.organizations"),
  );
  assert.equal(organizations.rows.length, 0);

  const profiles = await withRole("authenticated", ids.consumer, (client) =>
    client.query("select id from public.profiles"),
  );
  assert.deepEqual(
    profiles.rows.map((row) => row.id),
    [ids.consumer],
  );
});

test("admin sees all organizations, memberships, and staff roles", async () => {
  const organizations = await withRole("authenticated", ids.admin, (client) =>
    client.query("select id from public.organizations"),
  );
  // 4 test organizations + 4 seeded demo organizations must all be visible to admin.
  // Append-only application test orgs may also persist, so assert inclusion, not an exact total.
  const idSet = new Set(organizations.rows.map((row) => row.id));
  for (const id of [ids.orgA, ids.orgB, ids.orgPartner, ids.orgProcessor,
    "00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2",
    "00000000-0000-4000-8000-0000000000b1", "00000000-0000-4000-8000-0000000000c1"]) {
    assert.ok(idSet.has(id), `admin should see organization ${id}`);
  }

  const memberships = await withRole("authenticated", ids.admin, (client) =>
    client.query("select user_id from public.memberships"),
  );
  assert.ok(memberships.rows.length >= 4);

  const staffRoles = await withRole("authenticated", ids.admin, (client) =>
    client.query("select user_id from public.staff_roles"),
  );
  assert.equal(staffRoles.rows.length, 1);
});

test("processing partner sees only their own membership", async () => {
  const memberships = await withRole("authenticated", ids.processorA, (client) =>
    client.query("select org_id, role from public.memberships"),
  );
  assert.deepEqual(memberships.rows, [{ org_id: ids.orgProcessor, role: "PARTNER" }]);
});

test("authenticated users cannot self-grant membership or staff role", async () => {
  await assert.rejects(
    withRole("authenticated", ids.consumer, (client) =>
      client.query(
        "insert into public.memberships (user_id, org_id, role) values ($1, $2, 'BRAND')",
        [ids.consumer, ids.orgA],
      ),
    ),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("authenticated", ids.consumer, (client) =>
      client.query("insert into public.staff_roles (user_id, role) values ($1, 'ADMIN')", [
        ids.consumer,
      ]),
    ),
    (error) => error.code === "42501",
  );
});

test("authenticated users cannot create or modify organizations", async () => {
  await assert.rejects(
    withRole("authenticated", ids.brandA, (client) =>
      client.query("insert into public.organizations (type, name) values ('BRAND', 'Fake Brand')"),
    ),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("authenticated", ids.brandA, (client) =>
      client.query("update public.organizations set name = 'Changed' where id = $1", [ids.orgA]),
    ),
    (error) => error.code === "42501",
  );
});

test("profile updates are limited to the owner and safe columns", async () => {
  const own = await withRole("authenticated", ids.brandA, (client) =>
    client.query(
      "update public.profiles set display_name = 'Brand A Updated', city = 'Jakarta' where id = $1 returning id, display_name",
      [ids.brandA],
    ),
  );
  assert.equal(own.rows.length, 1);
  assert.equal(own.rows[0].display_name, "Brand A Updated");

  const other = await withRole("authenticated", ids.brandA, (client) =>
    client.query(
      "update public.profiles set display_name = 'Hacked' where id = $1 returning id",
      [ids.brandB],
    ),
  );
  assert.equal(other.rows.length, 0);

  await assert.rejects(
    withRole("authenticated", ids.brandA, (client) =>
      client.query("update public.profiles set id = $1 where id = $2", [ids.orgA, ids.brandA]),
    ),
    (error) => error.code === "42501",
  );
});

test("anonymous users have no access to foundation tables", async () => {
  await assert.rejects(
    withRole("anon", null, (client) => client.query("select id from public.organizations")),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("anon", null, (client) => client.query("select id from public.profiles")),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("anon", null, (client) => client.query("select user_id from public.memberships")),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("anon", null, (client) => client.query("select user_id from public.staff_roles")),
    (error) => error.code === "42501",
  );
});

test("a user cannot read another user's profile or insert one directly", async () => {
  const otherProfile = await withRole("authenticated", ids.brandA, (client) =>
    client.query("select id from public.profiles where id = $1", [ids.brandB]),
  );
  assert.equal(otherProfile.rows.length, 0);

  await assert.rejects(
    withRole("authenticated", ids.consumer, (client) =>
      client.query("insert into public.profiles (id, display_name) values ($1, 'Injected')", [
        ids.consumer,
      ]),
    ),
    (error) => error.code === "42501",
  );
});

test("authenticated users cannot update or delete membership and staff rows", async () => {
  await assert.rejects(
    withRole("authenticated", ids.brandA, (client) =>
      client.query("update public.memberships set role = 'PARTNER' where user_id = $1", [
        ids.brandA,
      ]),
    ),
    (error) => error.code === "42501",
  );

  await assert.rejects(
    withRole("authenticated", ids.admin, (client) =>
      client.query("delete from public.staff_roles where user_id = $1", [ids.admin]),
    ),
    (error) => error.code === "42501",
  );
});

test("membership helpers enforce organization and staff boundaries", async () => {
  const member = await withRole("authenticated", ids.brandA, (client) =>
    client.query("select public.is_org_member($1) as own, public.is_org_member($2) as other", [
      ids.orgA,
      ids.orgB,
    ]),
  );
  assert.equal(member.rows[0].own, true);
  assert.equal(member.rows[0].other, false);

  const staff = await withRole("authenticated", ids.admin, (client) =>
    client.query("select public.has_staff_role(array['ADMIN']::public.staff_role[]) as admin"),
  );
  assert.equal(staff.rows[0].admin, true);

  const partnerStaff = await withRole("authenticated", ids.partnerA, (client) =>
    client.query("select public.has_staff_role(array['ADMIN']::public.staff_role[]) as admin"),
  );
  assert.equal(partnerStaff.rows[0].admin, false);
});

test("membership role must match organization type even for service role", async () => {
  await assert.rejects(
    withRole("service_role", null, (client) =>
      client.query(
        "insert into public.memberships (user_id, org_id, role) values ($1, $2, 'BRAND')",
        [ids.consumer, ids.orgPartner],
      ),
    ),
    (error) => error.code === "23514",
  );
});

test("service role can provision a membership for a new organization", async () => {
  const newOrg = "20000000-0000-4000-8000-000000000099";

  await withRole("service_role", null, async (client) => {
    await client.query(
      "insert into public.organizations (id, type, name, is_demo) values ($1, 'BRAND', 'Brand Provisioned', true)",
      [newOrg],
    );
    await client.query(
      "insert into public.memberships (user_id, org_id, role) values ($1, $2, 'BRAND')",
      [ids.processingB, newOrg],
    );
  });

  const provisioned = await admin.query(
    "select count(*)::int as count from public.memberships where org_id = $1",
    [newOrg],
  );
  assert.equal(provisioned.rows[0].count, 1);
});
