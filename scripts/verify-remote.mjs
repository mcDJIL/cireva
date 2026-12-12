import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const demoPassword = process.env.SEED_PASSWORD;

if (!url || !anonKey || !serviceRoleKey || !demoPassword) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and SEED_PASSWORD are required.",
  );
  process.exit(1);
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const ORG = {
  brandA: "00000000-0000-4000-8000-0000000000a1",
  brandB: "00000000-0000-4000-8000-0000000000a2",
  partnerA: "00000000-0000-4000-8000-0000000000b1",
  processorA: "00000000-0000-4000-8000-0000000000c1",
};

const CAMPAIGN = {
  brandA: "50000000-0000-4000-8000-0000000000e1",
  brandB: "50000000-0000-4000-8000-0000000000e2",
};

function anonClient() {
  return createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function signIn(email) {
  const supabase = anonClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: demoPassword,
  });

  if (error) throw new Error(`Login ${email} gagal: ${error.message}`);
  if (!data.user) throw new Error(`Login ${email} tidak mengembalikan user.`);

  return { supabase, user: data.user };
}

let failures = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`not ok - ${name}: ${error.message}`);
  }
}

// GoTrue menolak domain contoh/reserved (tanpa MX valid) pada public signUp,
// jadi verifikasi registrasi memakai domain publik yang lolos validasi.
// Catatan: public signUp pada project remote memakai SMTP bawaan Supabase yang
// dibatasi beberapa email/jam. Verifikasi ini karena itu mem-provision user
// sementara lewat service role (trigger handle_new_user tetap teruji), lalu
// menguji login password dan RLS dengan sesi user tersebut.
const tempEmail = `cireva.t04.${Date.now()}@gmail.com`;
const tempPassword = `Smoke-1-${randomBytes(12).toString("base64url")}`;
let tempUserId = null;

try {
  await check("provisioning consumer membuat profil sendiri", async () => {
    const { data, error } = await admin.auth.admin.createUser({
      email: tempEmail,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { display_name: "Remote Register", city: "Bandung" },
    });

    if (error) throw new Error(error.message);
    if (!data.user) throw new Error("createUser tidak mengembalikan user.");
    tempUserId = data.user.id;

    const client = anonClient();
    const { error: loginError } = await client.auth.signInWithPassword({
      email: tempEmail,
      password: tempPassword,
    });
    if (loginError) throw new Error(loginError.message);

    const profile = await client
      .from("profiles")
      .select("display_name, city")
      .eq("id", tempUserId)
      .single();

    assert.equal(profile.error, null, profile.error?.message);
    assert.equal(profile.data?.display_name, "Remote Register");
    assert.equal(profile.data?.city, "Bandung");

    const organizations = await client.from("organizations").select("id");
    assert.equal(organizations.error, null, organizations.error?.message);
    assert.equal(organizations.data?.length, 0);
  });

  await check("consumer tidak dapat memberi dirinya membership", async () => {
    const client = anonClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: tempEmail,
      password: tempPassword,
    });
    if (error) throw new Error(error.message);

    const grant = await client.from("memberships").insert({
      user_id: data.user.id,
      org_id: ORG.brandA,
      role: "BRAND",
    });

    assert.ok(grant.error, "insert membership seharusnya ditolak");
  });

  await check("brand A hanya melihat organisasi dan membership sendiri", async () => {
    const { supabase, user } = await signIn("brand.a@cireva.test");

    const organizations = await supabase.from("organizations").select("id");
    assert.equal(organizations.error, null, organizations.error?.message);
    assert.deepEqual(
      organizations.data?.map((row) => row.id),
      [ORG.brandA],
    );

    const other = await supabase.from("organizations").select("id").eq("id", ORG.brandB);
    assert.equal(other.data?.length, 0);

    const memberships = await supabase.from("memberships").select("org_id, role");
    assert.deepEqual(memberships.data, [{ org_id: ORG.brandA, role: "BRAND" }]);

    const grant = await supabase.from("memberships").insert({
      user_id: user.id,
      org_id: ORG.brandB,
      role: "BRAND",
    });
    assert.ok(grant.error, "self-grant brand A seharusnya ditolak");
  });

  await check("brand B tidak dapat membaca data brand A", async () => {
    const { supabase } = await signIn("brand.b@cireva.test");

    const organizations = await supabase.from("organizations").select("id");
    assert.deepEqual(
      organizations.data?.map((row) => row.id),
      [ORG.brandB],
    );

    const other = await supabase.from("organizations").select("id").eq("id", ORG.brandA);
    assert.equal(other.data?.length, 0);
  });

  await check("partner dan processor hanya melihat membership sendiri", async () => {
    const partner = await signIn("partner.a@cireva.test");
    const partnerMemberships = await partner.supabase.from("memberships").select("org_id, role");
    assert.deepEqual(partnerMemberships.data, [
      { org_id: ORG.partnerA, role: "PARTNER" },
    ]);

    const processor = await signIn("processor.a@cireva.test");
    const processorMemberships = await processor.supabase
      .from("memberships")
      .select("org_id, role");
    assert.deepEqual(processorMemberships.data, [
      { org_id: ORG.processorA, role: "PROCESSOR" },
    ]);
  });

  await check("brand A hanya melihat kampanye, rate, dan funding sendiri", async () => {
    const { supabase } = await signIn("brand.a@cireva.test");

    const campaigns = await supabase.from("campaigns").select("id");
    assert.equal(campaigns.error, null, campaigns.error?.message);
    assert.deepEqual(
      campaigns.data?.map((row) => row.id),
      [CAMPAIGN.brandA],
    );

    const other = await supabase.from("campaigns").select("id").eq("id", CAMPAIGN.brandB);
    assert.equal(other.data?.length, 0);

    const rates = await supabase.from("campaign_rates").select("campaign_id");
    assert.equal(rates.error, null, rates.error?.message);
    assert.equal(rates.data?.length, 3);
    assert.ok(rates.data?.every((row) => row.campaign_id === CAMPAIGN.brandA));

    const reconciliation = await supabase
      .from("campaign_funding_reconciliation")
      .select("funded_rp, ledger_funding_rp, is_reconciled")
      .eq("campaign_id", CAMPAIGN.brandA)
      .single();
    assert.equal(reconciliation.error, null, reconciliation.error?.message);
    assert.equal(Number(reconciliation.data?.funded_rp), 100000);
    assert.equal(Number(reconciliation.data?.ledger_funding_rp), 100000);
    assert.equal(reconciliation.data?.is_reconciled, true);
  });

  await check("brand B hanya melihat kampanye dan rate sendiri", async () => {
    const { supabase } = await signIn("brand.b@cireva.test");

    const campaigns = await supabase.from("campaigns").select("id");
    assert.deepEqual(
      campaigns.data?.map((row) => row.id),
      [CAMPAIGN.brandB],
    );

    const rates = await supabase.from("campaign_rates").select("campaign_id");
    assert.equal(rates.data?.length, 2);
  });

  await check("katalog publik terbuka, rate dan budget tidak", async () => {
    const guest = anonClient();
    const catalog = await guest.from("catalog_products").select("id, brand_name");
    assert.equal(catalog.error, null, catalog.error?.message);
    assert.equal(catalog.data?.length, 8);

    const guestRates = await guest.from("campaign_rates").select("id");
    assert.ok(guestRates.error, "anon seharusnya tidak dapat membaca campaign_rates");

    const consumer = await signIn("konsumen@cireva.test");
    const consumerRates = await consumer.supabase.from("campaign_rates").select("id");
    assert.equal(consumerRates.data?.length, 0);

    const consumerCampaigns = await consumer.supabase.from("campaigns").select("id");
    assert.equal(consumerCampaigns.data?.length, 0);

    const consumerCatalog = await consumer.supabase.from("catalog_products").select("id");
    assert.equal(consumerCatalog.data?.length, 8);
  });

  await check("reviewer hanya melihat staff role sendiri", async () => {
    const reviewer = await signIn("reviewer@cireva.test");
    const staffRoles = await reviewer.supabase.from("staff_roles").select("role");
    assert.deepEqual(staffRoles.data, [{ role: "REVIEWER" }]);
  });

  await check("admin melihat semua organisasi dan staff role", async () => {
    const { supabase } = await signIn("admin@cireva.test");

    const organizations = await supabase.from("organizations").select("id");
    assert.equal(organizations.data?.length, 4);

    const staffRoles = await supabase.from("staff_roles").select("role");
    assert.equal(staffRoles.data?.length, 2);
  });
} finally {
  if (tempUserId) {
    const { error } = await admin.auth.admin.deleteUser(tempUserId);
    if (error) {
      console.error(`Cleanup user sementara gagal: ${error.message}`);
      failures += 1;
    } else {
      console.log("ok - user registrasi sementara dihapus");
    }
  }
}

if (failures > 0) {
  console.error(`${failures} remote check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log("All remote auth/RLS checks passed.");
}
