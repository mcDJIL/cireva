import { createLocalVisionProvider } from "./local-provider.ts";
import { createManualVisionProvider } from "./manual-provider.ts";
import type { VisionProvider } from "./types.ts";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

/**
 * Only loopback URLs are accepted. Sending user images to any remote endpoint
 * requires explicit team approval, so anything else falls back to review.
 */
export function isLoopbackUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function getVisionProvider(env: NodeJS.ProcessEnv = process.env): VisionProvider {
  if (env.VISION_PROVIDER !== "local") {
    return createManualVisionProvider("vision_provider_not_configured");
  }

  const url = env.VISION_SERVICE_URL;
  if (!url) return createManualVisionProvider("vision_service_url_missing");
  if (!isLoopbackUrl(url)) return createManualVisionProvider("vision_remote_not_approved");

  const configured = Number(env.VISION_TIMEOUT_MS ?? "");
  return createLocalVisionProvider({
    url,
    timeoutMs: Number.isFinite(configured) && configured > 0 ? configured : undefined,
  });
}
