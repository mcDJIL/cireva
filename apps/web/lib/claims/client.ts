"use client";

export class ApiError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

export async function claimApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  let body: unknown = null;
  try { body = await response.json(); } catch { /* Non-JSON failure maps below. */ }
  const envelope = body as { data: T; error: { code: string; message: string } | null } | null;
  if (!response.ok || !envelope || envelope.error) {
    const code = envelope?.error?.code ?? "SERVICE_UNAVAILABLE";
    const message = envelope?.error?.message ?? "Layanan sementara tidak tersedia. Coba lagi nanti.";
    throw new ApiError(code, message);
  }
  return envelope.data;
}
