import {
  createRemoteVisionProvider,
  DEEPSEEK_DEFAULT_BASE_URL,
  DEEPSEEK_DEFAULT_MODEL,
  isAllowedRemoteUrl,
} from "./remote-provider.ts";
import { createLocalVisionProvider, isLoopbackUrl } from "./local-provider.ts";
import { createManualVisionProvider } from "./manual-provider.ts";
import type { VisionProvider } from "./types.ts";

export { isLoopbackUrl } from "./local-provider.ts";

function parseTimeout(value: string | undefined): number | undefined {
  const parsed = Number(value ?? "");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/** Local mode is loopback-only; remote modes use approved hosts and separate credentials. */
export function getVisionProvider(env: NodeJS.ProcessEnv = process.env): VisionProvider {
  if (env.VISION_PROVIDER === "deepseek") {
    const apiKey = env.DEEPSEEK_API_KEY;
    if (!apiKey) return createManualVisionProvider("vision_api_key_missing");

    const baseUrl = env.VISION_BASE_URL ?? DEEPSEEK_DEFAULT_BASE_URL;
    if (!isAllowedRemoteUrl(baseUrl, "api.deepseek.com")) {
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
    const apiKey = env.VISION_API_KEY;
    if (!apiKey) return createManualVisionProvider("vision_api_key_missing");

    const baseUrl = env.VISION_SERVICE_URL ?? "";
    if (!isAllowedRemoteUrl(baseUrl, ["ai.sumopod.com", "api.inferhub.dev"])) {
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
