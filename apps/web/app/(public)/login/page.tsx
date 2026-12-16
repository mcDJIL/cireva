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

export const metadata: Metadata = {
  title: "Masuk",
  robots: { index: false, follow: false },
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
    <AuthPanel
      eyebrow="Cireva 2.0 · alur terverifikasi"
      title={
        <>
          Kembali Mengubah Kemasan Menjadi <span className="text-gradient-gold">Poin Bernilai.</span>
        </>
      }
      sub="Masuk untuk mengikuti klaim kemasan, menampilkan QR setoran, dan melihat riwayat poin final setelah penerimaan fisik mitra. Insentif diberikan dalam bentuk poin program."
      stats={[
        { hint: "Tarif aktif", value: "40 poin", caption: "per botol 42 g · v1", badge: "Aktif" },
        { hint: "Masa berlaku", value: "24 jam", caption: "QR setoran 30 menit", badge: "Sistem" },
      ]}
    >
      {!configured ? <ConfigNotice /> : null}
      {error ? (
        <Notice tone="danger" role="alert">{error}</Notice>
      ) : null}
      {notice ? (
        <Notice tone="success">{notice}</Notice>
      ) : null}

      <header className="grid gap-1.5 text-center">
        <h2 className="font-heading text-2xl font-extrabold tracking-tight text-inkdark">Selamat Datang Kembali</h2>
        <p className="mx-auto max-w-sm text-sm text-slate-500">
          Masuk ke akun Cireva Anda untuk mengelola klaim kemasan &amp; poin final.
        </p>
      </header>

      <RoleTabs mode="login" />

      <form action={loginAction} className="grid gap-3.5">
        <input type="hidden" name="next" value={next} />
        <AuthInput
          label="Alamat Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@domain.com"
        />
        <AuthInput
          label="Kata Sandi"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Masukkan kata sandi"
          hint="Reset kata sandi belum tersedia."
        />
        <SubmitButton
          disabled={!configured}
          className="!mt-1 !min-h-12 !w-full !rounded-full !bg-[linear-gradient(100deg,#00855d,#006948)] !text-sm !text-white !shadow-[0_14px_30px_rgba(0,105,72,0.28)] hover:!brightness-110"
        >
          Masuk ke Akun Cireva <Icon name="arrow" size={16} />
        </SubmitButton>
      </form>

      <p className="flex items-center justify-center gap-2 text-center text-[11px] leading-relaxed text-slate-500">
        <Icon name="shield" size={13} className="flex-none text-brand" />
        Dilindungi sesi terenkripsi; token QR tidak pernah disimpan atau dicatat.
      </p>

      <div className="border-t border-slate-100 pt-4 text-center text-sm text-slate-500">
        Belum punya akun Cireva?{" "}
        <Link href="/register" className="font-heading font-bold text-brand transition-colors hover:text-emerald-700">
          Daftar Sekarang →
        </Link>
      </div>
    </AuthPanel>
  );
}

export const instant = false;
