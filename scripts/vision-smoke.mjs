import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { getVisionProvider } from "../apps/web/lib/vision/index.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(
  readFileSync(path.join(repoRoot, "services/vision/catalog.demo.json"), "utf8"),
).products;

const provider = getVisionProvider();

if (provider.name === "manual-review") {
  console.error(
    "Vision provider belum siap. Set VISION_PROVIDER=deepseek dan DEEPSEEK_API_KEY di .env, lalu jalankan ulang.",
  );
  process.exit(1);
}

// Synthetic packaging mockup: enough to verify auth, request shape and JSON
// parsing. It is not a recognition-accuracy sample.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <rect width="512" height="512" fill="#f4f4f5"/>
  <rect x="176" y="150" width="160" height="270" rx="24" fill="#0f766e"/>
  <rect x="226" y="110" width="60" height="46" rx="10" fill="#99f6e4"/>
</svg>`;

const png = await sharp(Buffer.from(svg)).png().toBuffer();
const startedAt = Date.now();
const result = await provider.identify({ image: new Uint8Array(png), catalog });
const roundTripMs = Date.now() - startedAt;

console.log(
  JSON.stringify({ provider: provider.name, roundTripMs, result }, null, 2),
);

const fatalReasons = new Set([
  "vision_auth_error",
  "vision_rate_limited",
  "vision_http_error",
  "vision_invalid_response",
  "vision_unavailable",
  "vision_timeout",
]);

if (result.reasons.some((reason) => fatalReasons.has(reason))) {
  process.exitCode = 1;
}
