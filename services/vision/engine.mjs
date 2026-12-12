import path from "node:path";
import { fileURLToPath } from "node:url";
import { env, pipeline, RawImage } from "@huggingface/transformers";
import sharp from "sharp";

// Offline, open-weights model. No image ever leaves the machine: the model
// weights are downloaded once into .cache/vision and inference runs locally.
export const MODEL_ID = "Xenova/clip-vit-base-patch32";
export const MODEL_DTYPE = "q8";
export const MODEL_VERSION = `${MODEL_ID}@${MODEL_DTYPE}`;

const serviceRoot = path.dirname(fileURLToPath(import.meta.url));
env.cacheDir = process.env.VISION_CACHE_DIR ?? path.join(serviceRoot, ".cache", "vision");
env.allowLocalModels = false;

let classifierPromise = null;

export function loadModel() {
  if (!classifierPromise) {
    classifierPromise = pipeline("zero-shot-image-classification", MODEL_ID, {
      dtype: MODEL_DTYPE,
    });
  }
  return classifierPromise;
}

export async function decodeImage(buffer) {
  const { data, info } = await sharp(buffer)
    .rotate()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return new RawImage(new Uint8ClampedArray(data), info.width, info.height, info.channels);
}

/**
 * Runs zero-shot classification against the supplied catalog labels.
 * Scores are relative softmax similarities, not calibrated accuracy.
 */
export async function identify(buffer, labels) {
  const classifier = await loadModel();
  const image = await decodeImage(buffer);

  const startedAt = performance.now();
  const output = await classifier(image, labels);
  const latencyMs = Math.round(performance.now() - startedAt);

  const scores = output
    .map((entry) => ({ label: entry.label, score: Number(entry.score) }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((a, b) => b.score - a.score);

  return { modelVersion: MODEL_VERSION, latencyMs, scores };
}
