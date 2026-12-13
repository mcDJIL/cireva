import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CLAIM_ERRORS, ClaimError } from "./errors";

export async function requireClaimSession(allowed: "consumer" | "evidence" | "admin" | "partner" | "collection" | "processing" | "brand") {
  const viewer = await getViewer();
  if (!viewer) throw new ClaimError("AUTH_REQUIRED");
  const roleSets = { consumer: ["CONSUMER"], admin: ["ADMIN"], partner: ["PARTNER"], collection: ["PARTNER"], processing: ["PARTNER"], brand: ["BRAND"], evidence: ["CONSUMER", "ADMIN"] };
  const permits = roleSets[allowed];
  if (!viewer.roles.some((role) => permits.includes(role))) throw new ClaimError("FORBIDDEN");
  return { viewer, db: await createSupabaseServerClient() };
}

export async function claimResponse(action: () => Promise<unknown>, status = 200) {
  const requestId = randomUUID();
  const headers: Record<string, string> = { "Cache-Control": "no-store", "X-Request-Id": requestId };
  try {
    return NextResponse.json({ data: await action(), error: null }, { status, headers });
  } catch (error) {
    const code = error instanceof ClaimError ? error.code : "SERVICE_UNAVAILABLE";
    const [httpStatus, message] = CLAIM_ERRORS[code];
    if (code === "RATE_LIMITED") headers["Retry-After"] = "600";
    return NextResponse.json({ data: null, error: { code, message, requestId } }, { status: httpStatus, headers });
  }
}
