import {
  createRemoteVisionProvider,
  DEEPSEEK_DEFAULT_BASE_URL,
  DEEPSEEK_DEFAULT_MODEL,
  isAllowedRemoteUrl,
} from "./remote-provider.ts";
import { createLocalVisionProvider } from "./local-provider.ts";
import { createManualVisionProvider } from "./manual-provider.ts";
import type { VisionProvider } from "./types.ts";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

/**
 * Local mode only accepts loopback URLs. Remote gateways (DeepSeek, SumoPod,
 * ...) require an explicit provider value and a public https URL, which
 * represents the team's approval to send images off-machine.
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

function parseTimeout(value: string | undefined): number | undefined {
  const parsed = Number(value ?? "");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function getVisionProvider(env: NodeJS.ProcessEnv = process.env): VisionProvider {
  if (env.VISION_PROVIDER === "deepseek") {
    const apiKey = env.DEEPSEEK_API_KEY ?? env.VISION_API_KEY;
    if (!apiKey) return createManualVisionProvider("vision_api_key_missing");

    const baseUrl = env.VISION_BASE_URL ?? DEEPSEEK_DEFAULT_BASE_URL;
    if (!isAllowedRemoteUrl(baseUrl)) {
      return createManualVisionProvider("vision_base_url_not_allowed");
    }

    return createRemoteVisionProvider({
      apiKey,
      baseUrl,
      model: env.VISION_MODEL ?? DEEPSEEK_DEFAULT_MODEL,
      timeoutMs: parseTimeout(env.VISION_TIMEOUT_MS),
      strictJson: true,
    });
  }

  if (env.VISION_PROVIDER === "remote" || env.VISION_PROVIDER === "sumopod") {
    const apiKey = env.VISION_API_KEY ?? env.DEEPSEEK_API_KEY;
    if (!apiKey) return createManualVisionProvider("vision_api_key_missing");

    const baseUrl = env.VISION_SERVICE_URL ?? "";
    if (!isAllowedRemoteUrl(baseUrl)) {
      return createManualVisionProvider("vision_base_url_not_allowed");
    }

    const model = env.VISION_MODEL;
    if (!model) return createManualVisionProvider("vision_model_missing");

    return createRemoteVisionProvider({
      apiKey,
      baseUrl,
      model,
      timeoutMs: parseTimeout(env.VISION_TIMEOUT_MS),
    });
  }

  if (env.VISION_PROVIDER === "local") {
    const url = env.VISION_SERVICE_URL;
    if (!url) return createManualVisionProvider("vision_service_url_missing");
    if (!isLoopbackUrl(url)) return createManualVisionProvider("vision_remote_not_approved");

    return createLocalVisionProvider({ url, timeoutMs: parseTimeout(env.VISION_TIMEOUT_MS) });
  }

  return createManualVisionProvider("vision_provider_not_configured");
}
