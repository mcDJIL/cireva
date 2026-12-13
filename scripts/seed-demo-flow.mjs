// Seeds an end-to-end demo circulation flow through the real public RPCs:
// consumer scan -> vision suggestion -> confirm/QR -> partner acceptance ->
// one batch -> receipt -> full recovery outcome. Every row carries is_demo
// and the vision row is labeled model_version "seed-demo-v1" so synthetic
// data stays distinguishable. Re-running adopts AWAITING_CONFIRMATION orphans
// (fresh confirmation token) and skips entirely once collected data exists;
// command receipts use deterministic idempotency keys.
import { createHash, randomUUID, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const demoPassword = process.env.SEED_PASSWORD;

if (!url || !anonKey || !serviceRoleKey || !demoPassword) {
  console.error("NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and SEED_PASSWORD are required.");
  process.exit(1);
}

const claimCount = Math.min(8, Math.max(1, Number(process.argv.find((arg, index) => process.argv[index - 1] === "--claims") ?? 6)));

const ORG = {
  brandA: "00000000-0000-4000-8000-0000000000a1",
  partnerA: "00000000-0000-4000-8000-0000000000b1",
  processorA: "00000000-0000-4000-8000-0000000000c1",
};
const SEED_TAG = "seed-demo-2026-12";
const idemKey = (suffix) => `${SEED_TAG}-${suffix}`; // matches ^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$

const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });

function userClient() {
  return createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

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
  // RPC shapes vary: claim lifecycle returns flat receipts, batch/finance
  // commands and confirm wrap the payload in {data:...}.
  return body.data ?? body;
}

async function webpBytes(width = 96, height = 96) {
  const sharp = (await import("sharp")).default;
  return sharp({ create: { width, height, channels: 3, background: { r: 16, g: 105, b: 72 } } })
    .composite([{ input: Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#006948"/></svg>`), top: 0, left: 0 }])
    .webp().toBuffer();
}

async function uploadClaimEvidence(consumerId) {
  const bytes = await webpBytes();
  const path = `${consumerId}/${randomUUID()}/${createHash("sha256").update(bytes).digest("hex")}.webp`;
  const { error } = await admin.storage.from("claim-evidence").upload(path, bytes, { contentType: "image/webp", cacheControl: "0", upsert: false });
  if (error) throw new Error(`unggah bukti klaim gagal: ${error.message}`);
  return path;
}

async function uploadRecoveryEvidence(batchId) {
  const bytes = await webpBytes(64, 64);
  const path = `${batchId}/${randomUUID()}/${createHash("sha256").update(bytes).digest("hex")}.webp`;
  const { error } = await admin.storage.from("recovery-evidence").upload(path, bytes, { contentType: "image/webp", cacheControl: "0", upsert: false });
  if (error) throw new Error(`unggah bukti pemulihan gagal: ${error.message}`);
  return path;
}

const { data: existingClaims, error: existingError } = await admin
  .from("claims").select("id,status").eq("is_demo", true).order("created_at", { ascending: false }).limit(200);
if (existingError) {
  console.error(`not ok - cek klaim demo: ${existingError.message}`);
  process.exit(1);
}
const collectedExisting = existingClaims.filter((claim) => !["SCANNED", "AWAITING_CONFIRMATION", "READY_FOR_DROPOFF", "REVIEW_REQUIRED"].includes(claim.status));
const adoptable = existingClaims.filter((claim) => claim.status === "AWAITING_CONFIRMATION");
const stuckReady = existingClaims.filter((claim) => claim.status === "READY_FOR_DROPOFF");

if (collectedExisting.length > 0) {
  console.log(`ok - data demo terkumpul sudah ada (${collectedExisting.length} klaim); seeder dihentikan agar tidak menduplikasi alur.`);
  if (stuckReady.length > 0) console.log(`catatan: ${stuckReady.length} klaim READY_FOR_DROPOFF dari percobaan sebelumnya akan kedaluwarsa (token mentah tidak tersimpan).`);
  process.exit(0);
}
if (stuckReady.length > 0) {
  console.log(`catatan: ${stuckReady.length} klaim READY_FOR_DROPOFF yatim akan kedaluwarsa (token mentah tidak dapat dipulihkan).`);
}

const { data: activeRates, error: ratesError } = await admin
  .from("campaign_rates").select("product_id,campaign_id")
  .in("campaign_id", [ "50000000-0000-4000-8000-0000000000e1" ]);
if (ratesError || !activeRates?.length) {
  console.error(`not ok - tarif kampanye Brand A tidak tersedia: ${ratesError?.message ?? "kosong"}`);
  process.exit(1);
}
const rateCandidates = new Set(activeRates.map((row) => row.product_id));

const { data: products, error: productsError } = await admin
  .from("products").select("id,sku,material_category,reference_weight_g")
  .eq("brand_id", ORG.brandA).eq("eligible", true).order("sku").limit(50);
if (productsError || !products?.length) {
  console.error(`not ok - produk brand A tidak tersedia: ${productsError?.message ?? "kosong"}`);
  process.exit(1);
}
const product = products.find((row) => rateCandidates.has(row.id));
if (!product) {
  console.error("not ok - tidak ada produk Brand A dengan tarif kampanye aktif.");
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
const processor = await signIn("processor.a@cireva.test");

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

console.log(`Produk: ${product.sku} (${product.material_category}, ${product.reference_weight_g} g) · klaim: ${claimCount} · titik: ${usablePoints.length}`);

const collectedIds = [];
let totalWeight = 0;
let sequence = 0;

// Adopt AWAITING_CONFIRMATION orphans from interrupted runs: their vision
// candidate is still valid, so a fresh confirmation token works.
for (const orphan of adoptable) {
  const { data: vision, error: visionError } = await admin
    .from("vision_results").select("candidates,created_at").eq("claim_id", orphan.id).order("created_at", { ascending: false }).limit(1);
  if (visionError || !vision?.length) {
    console.log(`catatan: klaim yatim ${orphan.id.slice(0, 8)} dilewati (kandidat tidak dapat dibaca).`);
    continue;
  }
  const candidateId = vision[0].candidates?.[0]?.product_id;
  if (!candidateId || !rateCandidates.has(candidateId)) {
    console.log(`catatan: klaim yatim ${orphan.id.slice(0, 8)} dilewati (kandidat tanpa tarif kampanye aktif).`);
    continue;
  }
  sequence += 1;
  const suffix = String(sequence).padStart(2, "0");
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const confirmed = rpcEnvelope(await consumer.supabase.rpc("confirm_claim", {
    p_claim_id: orphan.id, p_candidate_id: candidateId, p_token_hash: tokenHash,
  }), `confirm_claim adopsi ${suffix}`);
  const accepted = rpcEnvelope(await partner.supabase.rpc("accept_claim", {
    p_claim_id: orphan.id, p_token_hash: tokenHash,
    p_measured_weight_g: product.reference_weight_g,
    p_material_confirmed: product.material_category,
    p_physical_checked: true,
    p_idempotency_key: idemKey(`adopt-${suffix}-accept`),
  }), `accept_claim adopsi ${suffix}`);
  collectedIds.push(orphan.id);
  totalWeight += product.reference_weight_g;
  console.log(`ok - adopsi ${suffix}: ${orphan.id.slice(0, 8)} · ${confirmed.pending_points} poin · ${accepted.status}`);
}

const toCreate = Math.max(0, claimCount - collectedIds.length);

for (let index = 0; index < toCreate; index += 1) {
  sequence += 1;
  const suffix = String(sequence).padStart(2, "0");
  const pointId = usablePoints[index % usablePoints.length].id;

  const path = await uploadClaimEvidence(consumer.user.id);
  const created = rpcEnvelope(await consumer.supabase.rpc("create_claim", {
    p_capture_source: "CAMERA", p_point_id: pointId, p_private_path: path,
  }), `create_claim ${suffix}`);
  const claimId = created.id;

  const lease = rpcEnvelope(await consumer.supabase.rpc("begin_claim_identification", { p_claim_id: claimId }), `begin_claim_identification ${suffix}`);

  rpcEnvelope(await admin.rpc("record_vision_result", {
    p_claim_id: claimId, p_consumer_id: consumer.user.id,
    p_lease_id: lease.lease_id, p_expected_version: lease.version,
    p_result: {
      source: "VISION_MODEL", decision: "SUGGEST", model_version: "seed-demo-v1",
      candidates: [{ product_id: product.id }], reasons: [],
    },
  }), `record_vision_result ${suffix}`);

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const confirmed = rpcEnvelope(await consumer.supabase.rpc("confirm_claim", {
    p_claim_id: claimId, p_candidate_id: product.id, p_token_hash: tokenHash,
  }), `confirm_claim ${suffix}`);

  const accepted = rpcEnvelope(await partner.supabase.rpc("accept_claim", {
    p_claim_id: claimId, p_token_hash: tokenHash,
    p_measured_weight_g: product.reference_weight_g,
    p_material_confirmed: product.material_category,
    p_physical_checked: true,
    p_idempotency_key: idemKey(`claim-${suffix}-accept`),
  }), `accept_claim ${suffix}`);

  collectedIds.push(claimId);
  totalWeight += product.reference_weight_g;
  console.log(`ok - klaim ${suffix}: ${claimId.slice(0, 8)} · ${confirmed.pending_points} poin · ${accepted.status}`);
}

if (collectedIds.length === 0) {
  console.log("Tidak ada klaim terkumpul untuk dibatch. Selesai tanpa perubahan batch.");
  process.exit(0);
}

const { data: openBatch } = await admin
  .from("batches").select("id,status").eq("partner_id", ORG.partnerA).eq("brand_id", ORG.brandA).in("status", ["OPEN", "IN_TRANSIT", "RECEIVED"]).maybeSingle();
if (openBatch) {
  console.log(`ok - batch ${openBatch.id.slice(0, 8)} masih berjalan (status ${openBatch.status}); batch baru dilewati.`);
  console.log("Selesai. Data demo siap untuk dashboard brand, wallet konsumen, dan riwayat.");
  process.exit(0);
}

const batchCreated = rpcEnvelope(await partner.supabase.rpc("create_batch", {
  p_claim_ids: collectedIds, p_processor_id: ORG.processorA,
  p_idempotency_key: idemKey("batch-create"),
}), "create_batch");
const batchId = batchCreated.batch_id;

rpcEnvelope(await partner.supabase.rpc("dispatch_batch", {
  p_batch_id: batchId, p_idempotency_key: idemKey("batch-dispatch"),
}), "dispatch_batch");

const receiptPath = await uploadRecoveryEvidence(batchId);
const registered = rpcEnvelope(await processor.supabase.rpc("register_recovery_evidence", {
  p_batch_id: batchId, p_private_path: receiptPath,
}), "register_recovery_evidence");
const evidenceId = registered.id;

const received = rpcEnvelope(await processor.supabase.rpc("receive_batch", {
  p_batch_id: batchId, p_idempotency_key: idemKey("batch-receive"),
  p_received_weight_g: totalWeight, p_evidence_id: evidenceId, p_reason: null,
}), "receive_batch");

const outcome = rpcEnvelope(await processor.supabase.rpc("record_outcome", {
  p_batch_id: batchId, p_idempotency_key: idemKey("batch-outcome"),
  p_recovered_weight_g: totalWeight, p_residual_weight_g: 0,
  p_evidence_id: evidenceId, p_reason: null,
}), "record_outcome");

console.log(`ok - batch ${batchId.slice(0, 8)}: ${received.status} -> ${outcome.status} (${totalWeight} g pulih penuh)`);
console.log("Selesai. Data demo siap untuk dashboard brand, wallet konsumen, dan riwayat.");
