import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildLabels } from "./catalog.mjs";
import { identify, loadModel, MODEL_VERSION } from "./engine.mjs";

const serviceRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(serviceRoot, "../..");
const catalog = JSON.parse(
  readFileSync(path.join(serviceRoot, "catalog.demo.json"), "utf8"),
).products;

function svgFor(index, variant) {
  const palette = [
    ["#0f766e", "#99f6e4"],
    ["#7c3aed", "#ddd6fe"],
    ["#b45309", "#fde68a"],
    ["#be123c", "#fecdd3"],
    ["#1d4ed8", "#bfdbfe"],
    ["#065f46", "#a7f3d0"],
    ["#9d174d", "#fbcfe8"],
    ["#374151", "#e5e7eb"],
  ];
  const [body, accent] = palette[index % palette.length];
  const shape = variant % 3;

  const bodyShape =
    shape === 0
      ? `<rect x="176" y="150" width="160" height="270" rx="24" fill="${body}"/>
         <rect x="226" y="110" width="60" height="46" rx="10" fill="${accent}"/>`
      : shape === 1
        ? `<rect x="140" y="210" width="232" height="200" rx="28" fill="${body}"/>
           <rect x="140" y="180" width="232" height="40" rx="12" fill="${accent}"/>`
        : `<rect x="196" y="130" width="120" height="290" rx="40" fill="${body}"/>
           <rect x="212" y="410" width="88" height="26" rx="8" fill="${accent}"/>`;

  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
    <rect width="512" height="512" fill="#f4f4f5"/>
    <ellipse cx="256" cy="446" rx="150" ry="18" fill="#d4d4d8"/>
    ${bodyShape}
    <rect x="212" y="250" width="88" height="70" rx="8" fill="#ffffff" opacity="0.85"/>
  </svg>`);
}

const images = catalog.map((entry, index) => ({
  name: `${entry.sku}-synthetic`,
  variant: index,
  label: entry.id,
}));

for (let extra = 0; extra < 4; extra += 1) {
  images.push({ name: `unknown-synthetic-${extra + 1}`, variant: extra + 8, label: null });
}

const labels = buildLabels(catalog);
const labelTexts = labels.map((entry) => entry.label);
const idByLabel = new Map(labels.map((entry) => [entry.label, entry.id]));

function percentile(values, ratio) {
  const sorted = [...values].sort((a, b) => a - b);
  const position = Math.min(sorted.length - 1, Math.ceil(ratio * sorted.length) - 1);
  return sorted[Math.max(0, position)];
}

const loadStartedAt = performance.now();
await loadModel();
const coldLoadMs = Math.round(performance.now() - loadStartedAt);

const runs = [];

for (let warmup = 0; warmup < 2; warmup += 1) {
  const buffer = await sharp(svgFor(warmup, warmup)).png().toBuffer();
  await identify(buffer, labelTexts);
}

for (const image of images) {
  const buffer = await sharp(svgFor(image.variant, image.variant)).png().toBuffer();
  const startedAt = performance.now();
  const result = await identify(buffer, labelTexts);
  const totalMs = Math.round(performance.now() - startedAt);
  const top = result.scores[0];

  runs.push({
    image: image.name,
    expectedProductId: image.label,
    topProductId: top ? (idByLabel.get(top.label) ?? null) : null,
    topScore: top ? Number(top.score.toFixed(4)) : null,
    inferenceMs: result.latencyMs,
    totalMs,
  });
}

const latencies = runs.map((run) => run.totalMs);
const report = {
  generatedAt: new Date().toISOString(),
  model: MODEL_VERSION,
  runtime: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: os.cpus()[0]?.model ?? "unknown",
    cpuCount: os.cpus().length,
    memoryGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
  },
  sampleSet: {
    kind: "synthetic-svg",
    note: "Synthetic packaging mockups validate the pipeline and latency only; they are not evidence of recognition accuracy on real packaging.",
    images: images.length,
    catalogSize: catalog.length,
  },
  coldLoadMs,
  warmLatencyMs: {
    p50: percentile(latencies, 0.5),
    p95: percentile(latencies, 0.95),
    min: Math.min(...latencies),
    max: Math.max(...latencies),
  },
  runs,
};

const outputDir = path.join(repoRoot, ".cache");
mkdirSync(outputDir, { recursive: true });
const outPath = path.join(outputDir, "vision-bench-results.json");
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);

console.log(`model: ${MODEL_VERSION}`);
console.log(`cold load: ${coldLoadMs} ms`);
console.log(
  `warm latency (n=${latencies.length}): p50 ${report.warmLatencyMs.p50} ms, p95 ${report.warmLatencyMs.p95} ms`,
);
for (const run of runs) {
  console.log(
    `- ${run.image}: top=${run.topProductId ?? "none"} score=${run.topScore ?? "n/a"} ${run.totalMs} ms`,
  );
}
console.log(`written: ${path.relative(repoRoot, outPath)}`);
