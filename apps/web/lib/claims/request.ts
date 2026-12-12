import { ClaimError } from "./errors.ts";
import { MAX_IMAGE_BYTES } from "./image.ts";

export function assertMutationOrigin(request: Request, appUrl = process.env.APP_URL) {
  if (!appUrl) throw new ClaimError("SERVICE_UNAVAILABLE");
  let origin: string;
  try { origin = new URL(appUrl).origin; }
  catch { throw new ClaimError("SERVICE_UNAVAILABLE"); }
  if (request.headers.get("origin") !== origin) throw new ClaimError("FORBIDDEN");
}

export async function readClaimJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > 4096) throw new ClaimError("PAYLOAD_TOO_LARGE");
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await reader.cancel(); throw new ClaimError("PAYLOAD_TOO_LARGE"); }
      chunks.push(value);
    }
    if (!size) return {};
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new ClaimError("UNSUPPORTED_MEDIA");
    try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch { throw new ClaimError("VALIDATION_ERROR"); }
  } finally { reader.releaseLock(); }
}

/** Bound the complete multipart stream before formData() allocates its parts. */
export async function readCaptureForm(request: Request): Promise<FormData> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data;")) {
    throw new ClaimError("UNSUPPORTED_MEDIA");
  }
  const maxBody = MAX_IMAGE_BYTES + 64 * 1024;
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maxBody)) {
    throw new ClaimError("PAYLOAD_TOO_LARGE");
  }
  if (!request.body) throw new ClaimError("VALIDATION_ERROR");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBody) {
        await reader.cancel();
        throw new ClaimError("PAYLOAD_TOO_LARGE");
      }
      chunks.push(value);
    }
    return await new Response(Buffer.concat(chunks), {
      headers: { "content-type": request.headers.get("content-type")! },
    }).formData();
  } catch (error) {
    if (error instanceof ClaimError) throw error;
    throw new ClaimError("VALIDATION_ERROR");
  } finally { reader.releaseLock(); }
}
