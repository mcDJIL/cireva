import http from "node:http";
import { buildLabels } from "./catalog.mjs";
import { identify, MODEL_VERSION } from "./engine.mjs";

const PORT = Number(process.env.VISION_PORT ?? 8787);
const HOST = process.env.VISION_HOST ?? "127.0.0.1";
const MAX_BODY_BYTES = 5 * 1024 * 1024;
const MAX_LABELS = 20;

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  response.end(body);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    request.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("BODY_TOO_LARGE"), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.on("error", reject);
  });
}

function parseRequest(raw) {
  let payload;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return { error: "INVALID_JSON" };
  }

  if (typeof payload?.imageBase64 !== "string" || payload.imageBase64.length === 0) {
    return { error: "IMAGE_REQUIRED" };
  }

  const catalog = Array.isArray(payload.catalog)
    ? payload.catalog.filter(
        (entry) =>
          typeof entry?.id === "string" &&
          typeof entry?.sku === "string" &&
          typeof entry?.name === "string" &&
          typeof entry?.form === "string" &&
          typeof entry?.materialCategory === "string",
      )
    : [];

  if (catalog.length === 0 || catalog.length > MAX_LABELS) {
    return { error: "CATALOG_INVALID" };
  }

  const image = Buffer.from(payload.imageBase64, "base64");
  if (image.length === 0) return { error: "IMAGE_REQUIRED" };
  if (image.length > MAX_BODY_BYTES) return { error: "IMAGE_TOO_LARGE" };

  return { image, catalog };
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? HOST}`);

  if (request.method === "GET" && url.pathname === "/health") {
    sendJson(response, 200, { ok: true, modelVersion: MODEL_VERSION });
    return;
  }

  if (request.method !== "POST" || url.pathname !== "/identify") {
    sendJson(response, 404, { error: "NOT_FOUND" });
    return;
  }

  try {
    const raw = await readBody(request);
    const parsed = parseRequest(raw);

    if (parsed.error) {
      sendJson(response, parsed.error === "IMAGE_TOO_LARGE" ? 413 : 400, {
        error: parsed.error,
      });
      return;
    }

    const labels = buildLabels(parsed.catalog);
    const result = await identify(
      parsed.image,
      labels.map((entry) => entry.label),
    );

    const idByLabel = new Map(labels.map((entry) => [entry.label, entry.id]));
    const scores = result.scores
      .map((entry) => ({ id: idByLabel.get(entry.label) ?? null, score: entry.score }))
      .filter((entry) => entry.id !== null);

    sendJson(response, 200, {
      modelVersion: result.modelVersion,
      latencyMs: result.latencyMs,
      scores,
    });
  } catch (error) {
    if (error.status === 413) {
      sendJson(response, 413, { error: "BODY_TOO_LARGE" });
      return;
    }
    // Never echo image data or stack traces to the caller.
    console.error(`[vision] identify failed: ${error.name}`);
    sendJson(response, 503, { error: "VISION_UNAVAILABLE" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[vision] listening on http://${HOST}:${PORT} (${MODEL_VERSION})`);
});
