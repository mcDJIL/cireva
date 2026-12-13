import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { getSupabasePublicEnv } from "./env";

/** Privileged storage transport only. Call after session, role and input validation. */
export function createEvidenceStorageClient() {
  return createRecognitionAdminClient().storage.from("claim-evidence");
}

export function createRecoveryStorageClient() {
  return createRecognitionAdminClient().storage.from("recovery-evidence");
}

/** Private brand-ownership evidence for organization applications. */
export function createApplicationStorageClient() {
  return createRecognitionAdminClient().storage.from("org-evidence");
}

/** Only the trusted record_vision_result RPC uses this for recognition writes. */
export function createRecognitionAdminClient() {
  if (typeof window !== "undefined") throw new Error("SERVER_ONLY");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("STORAGE_NOT_CONFIGURED");
  return createClient<Database>(getSupabasePublicEnv().url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
