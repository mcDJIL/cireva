import type { Metadata } from "next";
import Link from "next/link";
import { registerAction } from "@/app/auth-actions";
import { AuthInput } from "@/components/auth/auth-input";
import { AuthShell } from "@/components/auth/auth-shell";
import { ConfigNotice } from "@/components/auth/config-notice";
import { tryGetSupabasePublicEnv } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Daftar",
};

const ERROR_MESSAGES: Record<string, string> = {
  validation: "Periksa kembali isian. Kata sandi minimal 8 karakter.",
  config: "Supabase belum dikonfigurasi di environment aplikasi.",
  email_exists: "Email sudah terdaftar. Coba masuk atau gunakan email lain.",
  invalid_email: "Gunakan alamat email yang valid.",
  weak_password: "Kata sandi terlalu lemah. Gunakan minimal 8 karakter.",
  rate_limited: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.",
  auth_failed: "Pendaftaran gagal. Coba lagi.",
};

type RegisterPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const configured = tryGetSupabasePublicEnv() !== null;
  const errorCode = first(params.error);
  const error = errorCode ? (ERROR_MESSAGES[errorCode] ?? "Terjadi kesalahan. Coba lagi.") : null;

  return (
    <AuthShell
      title="Daftar akun konsumen"
      subtitle="Registrasi publik hanya membuat akun konsumen. Akun brand, mitra, dan pengelola diberikan oleh admin."
    >
      {!configured ? <ConfigNotice /> : null}
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}

      <form action={registerAction} className="space-y-4">
        <AuthInput
          label="Nama tampilan"
          name="display_name"
          autoComplete="name"
          required
          placeholder="Nama Anda"
        />
        <AuthInput
          label="Kota (opsional)"
          name="city"
          autoComplete="address-level2"
          placeholder="Contoh: Bandung"
        />
        <AuthInput
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@contoh.com"
        />
        <AuthInput
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="Minimal 8 karakter. Jangan gunakan kata sandi akun lain."
        />
        <button
          type="submit"
          disabled={!configured}
          className="w-full rounded-lg bg-emerald-800 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/30 disabled:cursor-not-allowed disabled:bg-zinc-400"
        >
          Daftar
        </button>
      </form>

      <p className="text-sm text-zinc-600">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-medium text-emerald-800 hover:underline">
          Masuk
        </Link>
      </p>
    </AuthShell>
  );
}

export const instant = false;
