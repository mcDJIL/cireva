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
import { Icon } from "@/components/public/icon";

export const metadata: Metadata = {
  title: "Daftar",
  robots: { index: false, follow: false },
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
    <AuthPanel
      eyebrow="Cireva 2.0 · registrasi konsumen"
      title={
        <>
          Mulai Transformasi Kemasan Bekas Menjadi <span className="text-gradient-gold">Poin &amp; Aksi Nyata.</span>
        </>
      }
      sub="Daftar dalam satu menit. Pindai kemasan, terima QR setoran, dan poin menjadi final setelah mitra memverifikasi fisik. Insentif diberikan dalam bentuk poin program."
      stats={[
        { hint: "Alur klaim", value: "4 langkah", caption: "pindai → konfirmasi → setor → final", badge: "Aktif" },
        { hint: "Verifikasi", value: "Mitra", caption: "timbangan & ceklis fisik", badge: "Proses" },
      ]}
    >
      {!configured ? <ConfigNotice /> : null}
      {error ? (
        <Notice tone="danger" role="alert">{error}</Notice>
      ) : null}

      <header className="grid gap-1.5 text-center">
        <h2 className="font-heading text-2xl font-extrabold tracking-tight text-inkdark">Buat Akun Cireva Anda</h2>
        <p className="mx-auto max-w-sm text-sm text-slate-500">
          Registrasi publik khusus akun konsumen. Tanpa KTP, rekening, atau data bank.
        </p>
      </header>

      <RoleTabs mode="register" />

      <form action={registerAction} className="grid gap-3.5">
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
          label="Alamat Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="contoh: nadia@domain.com"
        />
        <AuthInput
          label="Kata Sandi"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="Minimal 8 karakter"
          hint="Minimal 8 karakter (kombinasi huruf & angka). Jangan gunakan kata sandi akun lain."
        />
        <SubmitButton
          disabled={!configured}
          className="!mt-1 !min-h-12 !w-full !rounded-full !bg-[linear-gradient(100deg,#00855d,#006948)] !text-sm !text-white !shadow-[0_14px_30px_rgba(0,105,72,0.28)] hover:!brightness-110"
        >
          Buat Akun &amp; Mulai <Icon name="arrow" size={16} />
        </SubmitButton>
      </form>

      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
        <Icon name="shield" size={13} className="mt-0.5 flex-none text-brand" />
        Dengan mendaftar, Anda menyetujui penggunaan layanan ini untuk data kemasan yang Anda unggah. Tidak ada KTP, rekening, atau data bank yang diminta.
      </p>

      <div className="border-t border-slate-100 pt-4 text-center text-sm text-slate-500">
        Sudah memiliki akun Cireva?{" "}
        <Link href="/login" className="font-heading font-bold text-brand transition-colors hover:text-emerald-700">
          Masuk di Sini →
        </Link>
      </div>
    </AuthPanel>
  );
}

export const instant = false;
