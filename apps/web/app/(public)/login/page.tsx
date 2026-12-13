import type { Metadata } from "next";
import { SubmitButton } from "@/components/ui/submit-button";
import { Notice } from "@/components/ui/card";
import Link from "next/link";
import { loginAction } from "@/app/auth-actions";
import { AuthInput } from "@/components/auth/auth-input";
import { ConfigNotice } from "@/components/auth/config-notice";
import { tryGetSupabasePublicEnv } from "@/lib/supabase/env";
import { AuthPanel } from "@/components/public/auth-panel";
import { RoleTabs } from "@/components/public/role-tabs";
import { Icon } from "@/components/public/icon";
import { PublicShell } from "@/components/shell/public-shell";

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
    <PublicShell><AuthPanel
      eyebrow="Demo · Cireva alur verifikasi"
      title={<>Kembali mengelola setoran & poin Anda<span className="gold-text">.</span></>}
      sub="Masuk untuk mengikuti klaim kemasan, menampilkan QR setoran, dan melihat riwayat poin yang final setelah penerimaan fisik mitra."
      stats={[
        { hint: "Tarif demo", value: "40 poin", caption: "per botol 42 g · v1", badge: "Demo" },
        { hint: "Masa berlaku klaim", value: "24 jam", caption: "QR setoran 30 menit", badge: "Sistem" },
      ]}
    >
      {!configured ? <ConfigNotice /> : null}
      {error ? (
        <Notice tone="danger" role="alert">{error}</Notice>
      ) : null}
      {notice ? (
        <Notice tone="success">{notice}</Notice>
      ) : null}

      <header className="grid gap-2 text-center">
        <h2 className="text-2xl">Selamat Datang Kembali</h2>
        <p className="ui-muted">Masuk ke akun Cireva Anda untuk melanjutkan alur demo.</p>
      </header>

      <RoleTabs mode="login" />

      <form action={loginAction} className="ui-stack !gap-4">
        <input type="hidden" name="next" value={next} />
        <AuthInput
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@domain.com"
        />
        <AuthInput
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          hint="Reset kata sandi belum tersedia di demo."
        />
        <SubmitButton disabled={!configured} className="ui-full-width">
          Masuk ke Akun <Icon name="arrow" size={16} />
        </SubmitButton>
      </form>

      <p className="text-center ui-field-hint">Dilindungi sesi terenkripsi; token QR tidak pernah disimpan atau dicatat.</p>

      <p className="ui-muted">
        Belum punya akun Cireva?{" "}
        <Link href="/register" className="ui-link">
          Daftar Sekarang
        </Link>
      </p>
    </AuthPanel></PublicShell>
  );
}

export const instant = false;
