import { createHash } from "node:crypto";
import sharp from "sharp";
import { ClaimError } from "./errors.ts";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 24_000_000;

/** Decode actual pixels, reject animations/spoofs, auto-orient and discard metadata. */
export async function normalizeClaimImage(input: Uint8Array, declaredMime: string) {
  if (input.byteLength === 0) throw new ClaimError("INVALID_IMAGE");
  if (input.byteLength > MAX_IMAGE_BYTES) throw new ClaimError("PAYLOAD_TOO_LARGE");
  const formats = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" } as const;
  if (!(declaredMime in formats)) throw new ClaimError("UNSUPPORTED_MEDIA");

  try {
    const decoder = sharp(input, { failOn: "warning", limitInputPixels: MAX_IMAGE_PIXELS });
    const metadata = await decoder.metadata();
    if (metadata.format !== formats[declaredMime as keyof typeof formats] || (metadata.pages ?? 1) !== 1) {
      throw new ClaimError("INVALID_IMAGE");
    }
    const bytes = await decoder.rotate().resize({
      width: 2048, height: 2048, fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 85 }).toBuffer();
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new ClaimError("PAYLOAD_TOO_LARGE");
    return { bytes, sha256: createHash("sha256").update(bytes).digest("hex"), contentType: "image/webp" as const };
  } catch (error) {
    if (error instanceof ClaimError) throw error;
    throw new ClaimError("INVALID_IMAGE");
  }
}
