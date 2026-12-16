// Seeds COLLECTED (partner-accepted) demo claims that are NOT yet in any batch,
// so the partner dashboard "Buat Batch Baru" flow can be tested end to end.
// Runs the real public RPCs (create_claim -> vision SUGGEST -> confirm -> accept);
// every row carries is_demo and vision rows are labeled "seed-ready-v1".
// Unlike seed-demo-flow.mjs this script never creates a batch and can be re-run
// on purpose: each run adds fresh claims (idempotency keys are run-scoped).
import { createHash, randomUUID, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const demoPassword = process.env.SEED_PASSWORD;

if (!process.argv.includes("--demo")) {
  console.error("Script ini hanya untuk data demo. Jalankan ulang dengan flag --demo.");
  process.exit(1);
}
if (!url || !anonKey || !serviceRoleKey || !demoPassword) {
  console.error("NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and SEED_PASSWORD are required.");
  process.exit(1);
}

const claimCount = Math.min(12, Math.max(1, Number(process.argv.find((arg, index) => process.argv[index - 1] === "--claims") ?? 4)));

const ORG = { brandA: "00000000-0000-4000-8000-0000000000a1", campaignA: "50000000-0000-4000-8000-0000000000e1" };
const RUN_TAG = `seed-ready-${new Date().toISOString().slice(0, 10)}-${randomBytes(3).toString("hex")}`;

const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
const userClient = () => createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function signIn(email) {
  const supabase = userClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: demoPassword });
  if (error) throw new Error(`Login ${email} gagal: ${error.message}`);
  return { supabase, user: data.user };
}

function rpcEnvelope(result, context) {
  if (result.error) throw new Error(`${context} gagal: ${result.error.message}`);
  const body = result.data;
  if (!body || typeof body !== "object") throw new Error(`${context} gagal: respons tidak terduga ${JSON.stringify(body)}`);
  if (body.error) throw new Error(`${context} ditolak: ${body.error}`);
  return body.data ?? body;
}

async function webpBytes(width = 96, height = 96) {
  const sharp = (await import("sharp")).default;
  return sharp({ create: { width, height, channels: 3, background: { r: 16, g: 105, b: 72 } } })
    .composite([{ input: Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#006948"/></svg>`), top: 0, left: 0 }])
    .webp().toBuffer();
}

async function uploadClaimEvidence(consumerId, bytes) {
  const path = `${consumerId}/${randomUUID()}/${createHash("sha256").update(bytes).digest("hex")}.webp`;
  const { error } = await admin.storage.from("claim-evidence").upload(path, bytes, { contentType: "image/webp", cacheControl: "0", upsert: false });
  if (error) throw new Error(`unggah bukti klaim gagal: ${error.message}`);
  return path;
}

const { data: rates, error: ratesError } = await admin
  .from("campaign_rates").select("product_id").eq("campaign_id", ORG.campaignA);
if (ratesError || !rates?.length) {
  console.error(`not ok - tarif kampanye Brand A tidak tersedia: ${ratesError?.message ?? "kosong"}`);
  process.exit(1);
}
const rateProductIds = [...new Set(rates.map((row) => row.product_id))];

const { data: products, error: productsError } = await admin
  .from("products").select("id,sku,name,material_category,reference_weight_g")
  .eq("brand_id", ORG.brandA).eq("eligible", true).in("id", rateProductIds).order("sku");
if (productsError || !products?.length) {
  console.error(`not ok - produk Brand A dengan tarif aktif tidak tersedia: ${productsError?.message ?? "kosong"}`);
  process.exit(1);
}

const { data: points, error: pointsError } = await admin
  .from("collection_points").select("id").eq("active", true).order("created_at");
if (pointsError || !points?.length) {
  console.error(`not ok - titik pengumpulan tidak tersedia: ${pointsError?.message ?? "kosong"}`);
  process.exit(1);
}

const consumer = await signIn("konsumen@cireva.test");
const partner = await signIn("partner.a@cireva.test");

const { data: assignments, error: assignmentError } = await admin
  .from("point_assignments").select("point_id").eq("user_id", partner.user.id);
if (assignmentError || !assignments?.length) {
  console.error(`not ok - partner belum ditugaskan ke titik mana pun (jalankan seed point assignment terlebih dahulu): ${assignmentError?.message ?? "kosong"}`);
  process.exit(1);
}
const assignedPoints = new Set(assignments.map((row) => row.point_id));
const usablePoints = points.filter((point) => assignedPoints.has(point.id));
if (usablePoints.length === 0) {
  console.error("not ok - tidak ada titik aktif yang ditugaskan ke partner demo.");
  process.exit(1);
}

console.log(`Produk aktif Brand A: ${products.map((product) => `${product.name} (${product.material_category}, ${product.reference_weight_g} g)`).join(" · ")}`);
console.log(`Target: ${claimCount} klaim COLLECTED tanpa batch · titik: ${usablePoints.length}`);

const evidenceBytes = await webpBytes();
const created = [];

for (let index = 0; index < claimCount; index += 1) {
  const suffix = String(index + 1).padStart(2, "0");
  const product = products[index % products.length];
  const pointId = usablePoints[index % usablePoints.length].id;

  const path = await uploadClaimEvidence(consumer.user.id, evidenceBytes);
  const claim = rpcEnvelope(await consumer.supabase.rpc("create_claim", {
    p_capture_source: "CAMERA", p_point_id: pointId, p_private_path: path,
  }), `create_claim ${suffix}`);

  const lease = rpcEnvelope(await consumer.supabase.rpc("begin_claim_identification", { p_claim_id: claim.id }), `begin_claim_identification ${suffix}`);
  rpcEnvelope(await admin.rpc("record_vision_result", {
    p_claim_id: claim.id, p_consumer_id: consumer.user.id,
    p_lease_id: lease.lease_id, p_expected_version: lease.version,
    p_result: { source: "VISION_MODEL", decision: "SUGGEST", model_version: "seed-ready-v1", candidates: [{ product_id: product.id }], reasons: [] },
  }), `record_vision_result ${suffix}`);

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const confirmed = rpcEnvelope(await consumer.supabase.rpc("confirm_claim", {
    p_claim_id: claim.id, p_candidate_id: product.id, p_token_hash: tokenHash,
  }), `confirm_claim ${suffix}`);

  const accepted = rpcEnvelope(await partner.supabase.rpc("accept_claim", {
    p_claim_id: claim.id, p_token_hash: tokenHash,
    p_measured_weight_g: product.reference_weight_g,
    p_material_confirmed: product.material_category,
    p_physical_checked: true,
    p_idempotency_key: `${RUN_TAG}-${suffix}-accept`,
  }), `accept_claim ${suffix}`);

  created.push({ claimId: claim.id, product: product.name, material: product.material_category, weight: product.reference_weight_g });
  console.log(`ok - ${suffix}: ${claim.id.slice(0, 8)} · ${product.name} · ${confirmed.pending_points} poin · ${accepted.status}`);
}

console.log("\nSelesai. Klaim siap dibatch di /partner/batches (satu batch = satu brand + satu material):");
for (const item of created) console.log(`  ${item.claimId.slice(0, 8)} · ${item.product} · ${item.material} · ${item.weight} g`);
