import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { normalizeClaimImage, MAX_IMAGE_BYTES } from "../../apps/web/lib/claims/image.ts";
import { assertMutationOrigin, readCaptureForm } from "../../apps/web/lib/claims/request.ts";
import { claimListSchema, encodeClaimCursor } from "../../apps/web/lib/claims/validation.ts";
import { createClaim, getClaimEvidence } from "../../apps/web/lib/claims/service.ts";

const point = "30000000-0000-4000-8000-0000000000d1";
const owner = randomUUID();
const pixels = () => sharp({ create: { width: 32, height: 24, channels: 3, background: "green" } });
const code = (expected) => (error) => error.code === expected;

test("real JPEG/PNG/WebP pixels decode, normalize to WebP, and strip EXIF", async () => {
  for (const format of ["jpeg", "png", "webp"]) {
    const input = await pixels().withExif({ IFD0: { Artist: "PRIVATE", ImageDescription: "location" } }).toFormat(format).toBuffer();
    const output = await normalizeClaimImage(input, `image/${format}`);
    const metadata = await sharp(output.bytes).metadata();
    assert.equal(metadata.format, "webp"); assert.equal(metadata.exif, undefined);
    assert.equal(metadata.width, 32); assert.match(output.sha256, /^[0-9a-f]{64}$/);
  }
});

test("rejects spoofed MIME, corrupt bytes, SVG, empty and oversized input", async () => {
  const png = await pixels().png().toBuffer();
  await assert.rejects(normalizeClaimImage(png, "image/jpeg"), code("INVALID_IMAGE"));
  await assert.rejects(normalizeClaimImage(Buffer.from("not an image"), "image/png"), code("INVALID_IMAGE"));
  await assert.rejects(normalizeClaimImage(Buffer.from("<svg/>"), "image/svg+xml"), code("UNSUPPORTED_MEDIA"));
  await assert.rejects(normalizeClaimImage(Buffer.alloc(0), "image/png"), code("INVALID_IMAGE"));
  await assert.rejects(normalizeClaimImage(Buffer.alloc(MAX_IMAGE_BYTES + 1), "image/png"), code("PAYLOAD_TOO_LARGE"));
  await assert.rejects(normalizeClaimImage(png.subarray(0, 35), "image/png"), code("INVALID_IMAGE"));
});

test("rejects images over pixel limit and animating WebP", async () => {
  const bomb = await sharp({ create: { width: 5000, height: 5000, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(normalizeClaimImage(bomb, "image/png"), code("INVALID_IMAGE"));
  // Two raw pages become a real animated WebP, not a forged header.
  const frames = Buffer.alloc(16 * 16 * 3 * 2, 100);
  frames.fill(220, 16 * 16 * 3);
  const animated = await sharp(frames, {
    raw: { width: 16, height: 32, channels: 3, pageHeight: 16 },
  }).webp({ loop: 0, delay: [100, 100] }).toBuffer();
  await assert.rejects(normalizeClaimImage(animated, "image/webp"), code("INVALID_IMAGE"));
});

test("same-origin mutation checks fail closed for missing, foreign and malformed configuration", () => {
  const request = (origin) => new Request("https://app.test/api/v1/claims", { method: "POST", headers: origin ? { origin } : {} });
  assert.doesNotThrow(() => assertMutationOrigin(request("https://app.test"), "https://app.test"));
  assert.throws(() => assertMutationOrigin(request(null), "https://app.test"), code("FORBIDDEN"));
  assert.throws(() => assertMutationOrigin(request("https://evil.test"), "https://app.test"), code("FORBIDDEN"));
  assert.throws(() => assertMutationOrigin(request("https://app.test"), "bad"), code("SERVICE_UNAVAILABLE"));
});

test("multipart parser reads valid form and bounds stream even without content-length", async () => {
  const form = new FormData(); form.set("point_id", point);
  const valid = new Request("https://app.test", { method: "POST", body: form });
  assert.equal((await readCaptureForm(valid)).get("point_id"), point);
  await assert.rejects(readCaptureForm(new Request("https://app.test", { method: "POST", body: "{}" })), code("UNSUPPORTED_MEDIA"));
  const big = new Request("https://app.test", {
    method: "POST", body: Buffer.alloc(MAX_IMAGE_BYTES + 65537),
    headers: { "content-type": "multipart/form-data; boundary=x" },
  });
  await assert.rejects(readCaptureForm(big), code("PAYLOAD_TOO_LARGE"));
  const broken = new Request("https://app.test", { method: "POST", body: "broken", headers: { "content-type": "multipart/form-data; boundary=x" } });
  await assert.rejects(readCaptureForm(broken), code("VALIDATION_ERROR"));
});

test("pagination validates statuses, limits, cursor filters and WIB date range", () => {
  const cursor = { id: randomUUID(), created_at: "2026-12-13T01:00:00+00:00" };
  const parsed = claimListSchema.parse({ cursor: encodeClaimCursor(cursor), from: "2026-12-13", to: "2026-12-14" });
  assert.deepEqual(parsed.cursor, cursor); assert.equal(parsed.limit, 20);
  assert.equal(parsed.from, "2026-12-13T00:00:00+07:00");
  for (const value of [{ cursor: "garbage" }, { limit: "101" }, { status: "PAID" }, { from: "2026-12-14", to: "2026-12-13" }, { user_id: owner }]) {
    assert.equal(claimListSchema.safeParse(value).success, false);
  }
  const injected = encodeClaimCursor({ ...cursor, id: "x),consumer_id.neq.null" });
  assert.equal(claimListSchema.safeParse({ cursor: injected }).success, false);
});

async function captureForm() {
  const form = new FormData(); form.set("point_id", point); form.set("capture_source", "CAMERA");
  form.set("image", new File([await pixels().jpeg().toBuffer()], "untrusted-name.jpg", { type: "image/jpeg" }));
  return form;
}

test("service uses generated paths and RPC, compensates known DB rejection", async () => {
  const uploaded = []; const removed = [];
  const storage = { upload: async (...args) => { uploaded.push(args); return { error: null }; }, remove: async (paths) => { removed.push(...paths); return { error: null }; } };
  const db = { rpc: async (_name, args) => {
    assert.match(args.p_private_path, new RegExp(`^${owner}/[a-f0-9-]+/[a-f0-9]{64}\\.webp$`));
    assert.equal(args.p_capture_source, "CAMERA");
    assert.equal(args.p_point_id, point); assert.equal(args.consumer_id, undefined);
    return { error: { message: "NOT_FOUND" }, data: null };
  } };
  await assert.rejects(createClaim(db, storage, owner, await captureForm()), code("NOT_FOUND"));
  assert.equal(uploaded.length, 1); assert.equal(uploaded[0][2].upsert, false);
  assert.deepEqual(removed, [uploaded[0][0]]);
});

test("service never deletes possibly committed evidence on an uncertain network failure", async () => {
  const storage = { upload: async () => ({ error: null }), remove: async () => assert.fail("must retain evidence") };
  await assert.rejects(createClaim({ rpc: async () => { throw new Error("network"); } }, storage, owner, await captureForm()), code("SERVICE_UNAVAILABLE"));
  await assert.rejects(createClaim({ rpc: async () => ({ error: { message: "network failed" }, data: null }) }, storage, owner, await captureForm()), code("SERVICE_UNAVAILABLE"));
});

test("successful registration returns the database receipt, while upload failure never creates a claim", async () => {
  const receipt = { id: randomUUID(), image_id: randomUUID(), status: "SCANNED", is_demo: true };
  const db = { rpc: async () => ({ data: receipt, error: null }) };
  const storage = { upload: async () => ({ error: null }), remove: async () => assert.fail("must retain committed evidence") };
  assert.deepEqual(await createClaim(db, storage, owner, await captureForm()), receipt);
  await assert.rejects(createClaim({ rpc: async () => assert.fail("upload failed") }, {
    upload: async () => ({ error: { message: "storage unavailable" } }),
  }, owner, await captureForm()), code("SERVICE_UNAVAILABLE"));
});

test("service rejects duplicated fields and supplied identity before upload", async () => {
  const storage = { upload: async () => assert.fail("no upload expected") };
  for (const field of ["user_id", "point_id"]) {
    const form = await captureForm(); form.append(field, owner);
    await assert.rejects(createClaim({}, storage, owner, form), code("VALIDATION_ERROR"));
  }
});

test("evidence signing does not run for a missing/out-of-scope image", async () => {
  const db = {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
    storage: { from: () => assert.fail("must not sign a guessed path") },
  };
  await assert.rejects(getClaimEvidence(db, randomUUID()), code("NOT_FOUND"));
});
