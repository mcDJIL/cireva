import type { Metadata } from "next";
import Link from "next/link";
import { loginAction } from "@/app/auth-actions";
import { AuthInput } from "@/components/auth/auth-input";
import { AuthShell } from "@/components/auth/auth-shell";
import { ConfigNotice } from "@/components/auth/config-notice";
import { tryGetSupabasePublicEnv } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Masuk",
};

const ERROR_MESSAGES: Record<string, string> = {
  validation: "Periksa kembali email dan kata sandi.",
  config: "Supabase belum dikonfigurasi di environment aplikasi.",
  invalid_credentials: "Email atau kata sandi salah.",
  invalid_email: "Gunakan alamat email yang valid.",
  check_email: "Konfirmasi email terlebih dahulu, lalu masuk kembali.",
  rate_limited: "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.",
  auth_failed: "Tidak dapat masuk. Coba lagi.",
};

const NOTICE_MESSAGES: Record<string, string> = {
  check_email: "Akun dibuat. Cek email untuk konfirmasi sebelum masuk.",
  registered: "Akun berhasil dibuat. Silakan masuk.",
};

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const configured = tryGetSupabasePublicEnv() !== null;
  const errorCode = first(params.error);
  const noticeCode = first(params.notice);
  const next = first(params.next) ?? "";
  const error = errorCode ? (ERROR_MESSAGES[errorCode] ?? "Terjadi kesalahan. Coba lagi.") : null;
  const notice = noticeCode ? (NOTICE_MESSAGES[noticeCode] ?? null) : null;

  return (
    <AuthShell title="Masuk ke Cireva" subtitle="Gunakan akun yang sudah terdaftar.">
      {!configured ? <ConfigNotice /> : null}
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}

      <form action={loginAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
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
          autoComplete="current-password"
          required
        />
        <button
          type="submit"
          disabled={!configured}
          className="w-full rounded-lg bg-emerald-800 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/30 disabled:cursor-not-allowed disabled:bg-zinc-400"
        >
          Masuk
        </button>
      </form>

      <p className="text-sm text-zinc-600">
        Belum punya akun?{" "}
        <Link href="/register" className="font-medium text-emerald-800 hover:underline">
          Daftar sebagai konsumen
        </Link>
      </p>
    </AuthShell>
  );
}

export const instant = false;
