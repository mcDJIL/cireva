import type { Metadata } from "next";
import { SubmitButton } from "@/components/ui/submit-button";
import { Notice } from "@/components/ui/card";
import Link from "next/link";
import { registerAction } from "@/app/auth-actions";
import { AuthInput } from "@/components/auth/auth-input";
import { ConfigNotice } from "@/components/auth/config-notice";
import { tryGetSupabasePublicEnv } from "@/lib/supabase/env";
import { AuthPanel } from "@/components/public/auth-panel";
import { RoleTabs } from "@/components/public/role-tabs";
import { PublicShell } from "@/components/shell/public-shell";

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
    <PublicShell><AuthPanel
      eyebrow="Demo · registrasi konsumen"
      title={<>Mulai transformasi botol bekas menjadi poin & catatan sirkular<span className="gold-text">.</span></>}
      sub="Daftar dalam satu menit. Pindai kemasan, terima QR setoran, dan poin menjadi final setelah mitra memverifikasi fisik. Insentif berupa simulasi demo, bukan pembayaran."
      stats={[
        { hint: "Alur demo", value: "4 langkah", caption: "pindai → konfirmasi → setor → final", badge: "Demo" },
        { hint: "Verifikasi", value: "Mitra", caption: "timbangan & ceklis fisik", badge: "Proses" },
      ]}
    >
      {!configured ? <ConfigNotice /> : null}
      {error ? (
        <Notice tone="danger" role="alert">{error}</Notice>
      ) : null}

      <header className="grid gap-2 text-center">
        <h2 className="text-2xl">Buat Akun Cireva Anda</h2>
        <p className="ui-muted">Registrasi publik khusus akun konsumen.</p>
      </header>

      <RoleTabs mode="register" />

      <form action={registerAction} className="ui-stack !gap-4">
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
          placeholder="contoh: nadia@domain.com"
        />
        <AuthInput
          label="Kata sandi"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          hint="Minimal 8 karakter (kombinasi huruf & angka). Jangan gunakan kata sandi akun lain."
        />
        <SubmitButton disabled={!configured} className="ui-full-width">
          Buat Akun & Mulai Demo →
        </SubmitButton>
      </form>

      <p className="ui-field-hint">Dengan mendaftar, Anda menyetujui penggunaan demo ini untuk data kemasan yang Anda unggah. Tidak ada KTP, rekening, atau data bank yang diminta.</p>

      <p className="ui-muted">
        Sudah memiliki akun Cireva?{" "}
        <Link href="/login" className="ui-link">
          Masuk di Sini →
        </Link>
      </p>
    </AuthPanel></PublicShell>
  );
}

export const instant = false;
