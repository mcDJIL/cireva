import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWalletSummary, countConsumerClaims, COLLECTED_STATUSES, RUNNING_STATUSES } from "@/lib/wallet/service";
import { updateProfileAction } from "./actions";
import { TextField } from "@/components/ui/form-field";
import { Badge, Notice } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { LogoutButton } from "@/components/auth/logout-button";
import { Icon } from "@/components/public/icon";
import { IconTile, Panel } from "@/components/consumer/ui";

export const metadata: Metadata = {
  title: "Profil Konsumen",
};

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value));
const points = (value: number) => new Intl.NumberFormat("id-ID").format(value);

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => Array.from(part)[0]?.toLocaleUpperCase("id-ID") ?? "").join("") || "C";
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const db = await createSupabaseServerClient();

  const [profile, wallet, totals, collected, running, ended, authUser] = await Promise.all([
    db.from("profiles").select("display_name,city,created_at").eq("id", viewer.userId).maybeSingle(),
    getWalletSummary(db, viewer.userId).catch(() => null),
    countConsumerClaims(db, viewer.userId).catch(() => null),
    countConsumerClaims(db, viewer.userId, COLLECTED_STATUSES).catch(() => null),
    countConsumerClaims(db, viewer.userId, RUNNING_STATUSES).catch(() => null),
    countConsumerClaims(db, viewer.userId, ["REJECTED", "EXPIRED"]).catch(() => null),
    db.auth.getUser().catch(() => null),
  ]);

  const displayName = profile?.data?.display_name ?? viewer.displayName;
  const city = profile?.data?.city ?? "";
  const joinedAt = profile?.data?.created_at ? dateLabel(profile.data.created_at) : null;
  const emailVerified = !!authUser?.data?.user?.email_confirmed_at;
  const memberRef = `#CRV-${viewer.userId.slice(0, 8).toUpperCase()}`;
  const share = wallet && wallet.final_points + wallet.pending_points > 0
    ? Math.round((wallet.final_points / (wallet.final_points + wallet.pending_points)) * 100)
    : 0;

  const activity = [
    { label: "Kemasan dipindai", value: totals, icon: "scan" as const, tone: "emerald" as const },
    { label: "Diterima mitra", value: collected, icon: "recycle" as const, tone: "mint" as const },
    { label: "Sedang berjalan", value: running, icon: "bolt" as const, tone: "sky" as const },
    { label: "Ditolak / kedaluwarsa", value: ended, icon: "doc" as const, tone: "gold" as const },
  ];

  return (
    <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
      <header className="animate-fade-up flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf5] px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#006948] uppercase">
            <span className="size-1.5 rounded-full bg-[#10b981]" aria-hidden="true" /> Identitas &amp; reputasi
          </span>
          <h1 className="mt-3 font-heading text-[clamp(1.55rem,3.6vw,2.2rem)] leading-tight font-extrabold tracking-[-0.035em] text-[#131b2e]">
            Profil &amp; <span className="text-[#006948]">Status Akun</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#3d4a42]">
            Kelola identitas akun dan pantau ringkasan aktivitas setoran Anda. Hanya nama dan kota yang dapat diubah; tanpa data bank atau KTP.
          </p>
        </div>
        <Badge tone="demo">Profil akun demo</Badge>
      </header>

      {params.saved ? <Notice tone="success">Perubahan profil tersimpan.</Notice> : null}
      {params.error === "validation" ? <Notice tone="warning" role="alert">Periksa kembali nama pengguna (1–80 karakter) dan kota.</Notice> : null}
      {params.error === "failed" ? <Notice tone="danger" role="alert">Perubahan gagal disimpan. Coba lagi.</Notice> : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[0.95fr_1.1fr] lg:items-start">
        <Panel className="animate-fade-up overflow-hidden">
          <span className="block h-1.5 bg-[linear-gradient(90deg,#006948,#10b981,#fbbf24)]" aria-hidden="true" />
          <div className="grid gap-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-4">
              <span className="grid size-16 flex-none place-items-center rounded-full bg-[linear-gradient(135deg,#006948,#10b981)] font-heading text-xl font-extrabold text-white shadow-[0_14px_26px_-14px_rgba(0,105,72,0.9)]" aria-hidden="true">{initials(displayName)}</span>
              <div className="grid min-w-0 gap-1">
                <p className="font-heading text-lg font-extrabold break-words text-[#131b2e]">{displayName}</p>
                <p className="truncate text-xs text-[#5c6b64]">{viewer.email ?? "Tanpa email"}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[0.625rem] font-bold text-[#006948]">ID Anggota: {memberRef}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fffbeb] px-2.5 py-0.5 text-[0.625rem] font-bold text-[#b15f00]">Akun konsumen</span>
                </div>
              </div>
            </div>

            <div className="rounded-[1.25rem] border border-[#fbbf2466] bg-[linear-gradient(160deg,#fffbeb,#fef3c7)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-heading text-sm font-bold text-[#131b2e]"><Icon name="coins" size={16} className="text-[#b15f00]" /> Saldo poin demo</p>
                <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[0.625rem] font-bold text-[#b15f00]">Simulasi</span>
              </div>
              {wallet ? <>
                <p className="mt-2 font-heading text-3xl font-extrabold text-[#131b2e] tabular-nums">{points(wallet.final_points)} <span className="text-sm font-bold text-[#006948]">poin final</span></p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#f59e0b33]" role="presentation">
                  <div className="h-full rounded-full bg-[linear-gradient(90deg,#fbbf24,#f59e0b)] transition-[width] duration-700" style={{ width: `${share}%` }} />
                </div>
                <p className="mt-2 text-[0.6875rem] leading-relaxed text-[#7a4a08]">{points(wallet.pending_points)} poin tertunda menunggu verifikasi fisik mitra · belum bisa ditukar. {wallet.final_points + wallet.pending_points > 0 ? `${share}% poin akun sudah final.` : ""}</p>
              </> : <span className="ui-skeleton !my-2 !w-40" aria-hidden="true" />}
            </div>

            <div className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-base font-bold text-[#131b2e]">Ringkasan Aktivitas</h2>
                <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[0.625rem] font-bold text-[#006948]">{collected ?? "—"} diterima</span>
              </div>
              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                {activity.map((item) => (
                  <div key={item.label} className="group rounded-[1.1rem] border border-[#e2ece6] bg-[#fbfdfc] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b98166] hover:bg-white hover:shadow-[0_12px_24px_-18px_rgba(2,21,13,0.4)]">
                    <IconTile icon={item.icon} tone={item.tone} size="sm" />
                    <p className="mt-2.5 font-heading text-xl font-extrabold text-[#131b2e] tabular-nums">{item.value ?? "—"}</p>
                    <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-[#5c6b64]">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <p className="flex items-start gap-2 border-t border-[#e2ece6] pt-4 text-[0.6875rem] leading-relaxed text-[#5c6b64]">
              <Icon name="check" size={15} className="mt-0.5 flex-none text-[#006948]" />
              Progres ini dihitung dari ledger dan klaim akun Anda sendiri. Lencana, tier, dan reputasi tersimulasi tidak ditampilkan karena belum ada backendnya.
            </p>
          </div>
        </Panel>

        <div className="grid content-start gap-5">
          <Panel className="animate-fade-up delay-100 grid gap-4 p-5 sm:p-6" aria-label="Informasi akun dan domisili">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <IconTile icon="user" tone="emerald" />
                <div className="min-w-0">
                  <h2 className="font-heading text-base font-bold text-[#131b2e]">Informasi Akun &amp; Domisili</h2>
                  <p className="text-xs leading-relaxed text-[#5c6b64]">Nama dan kota menyimpan perubahan langsung ke profil Supabase akun Anda melalui kebijakan RLS.</p>
                </div>
              </div>
              <span className={`inline-flex flex-none items-center gap-1 rounded-full px-2.5 py-1 text-[0.625rem] font-bold ${emailVerified ? "bg-[#ecfdf5] text-[#006948]" : "bg-[#fffbeb] text-[#b15f00]"}`}>
                <Icon name="check" size={12} /> {emailVerified ? "Tervalidasi" : "Belum terverifikasi"}
              </span>
            </div>

            <form action={updateProfileAction} className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField id="display_name" name="display_name" label="Nama Pengguna" required defaultValue={displayName} maxLength={80} autoComplete="name" className="!min-h-11 !rounded-xl !border-[#cfe0d7] !bg-white" />
                <TextField id="email" name="email" label="Email Terdaftar" defaultValue={viewer.email ?? ""} disabled hint={emailVerified ? "Email terverifikasi" : "Email belum terverifikasi"} className="!min-h-11 !rounded-xl !border-[#cfe0d7] !bg-[#f8fbf9]" />
                <TextField id="city" name="city" label="Kota Domisili" defaultValue={city} maxLength={80} placeholder="Mis. Surabaya" autoComplete="address-level2" className="!min-h-11 !rounded-xl !border-[#cfe0d7] !bg-white" />
                <TextField id="member_ref" label="ID Anggota" defaultValue={memberRef} disabled hint="Pengenal akun, tidak dapat diubah" className="!min-h-11 !rounded-xl !border-[#cfe0d7] !bg-[#f8fbf9]" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2ece6] pt-4">
                <p className="text-[0.6875rem] text-[#5c6b64]">{joinedAt ? `Bergabung ${joinedAt} WIB` : null}</p>
                <SubmitButton loadingLabel="Menyimpan…" className="!min-h-11 !rounded-full !bg-[linear-gradient(100deg,#006948,#10b981)] !px-5 hover:!brightness-105">Simpan Perubahan</SubmitButton>
              </div>
            </form>
          </Panel>

          <Panel className="animate-fade-up delay-200 grid gap-4 p-5 sm:p-6" aria-label="Keamanan akun">
            <div className="flex items-center gap-3">
              <IconTile icon="lock" tone="gold" />
              <div>
                <h2 className="font-heading text-base font-bold text-[#131b2e]">Keamanan Akun</h2>
                <p className="text-xs text-[#5c6b64]">Keluar dari sesi peramban ini</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="[&_button]:!min-h-11 [&_button]:!rounded-full [&_button]:!px-5"><LogoutButton variant="danger" icon /></div>
              <span className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">Demo ini tidak menyimpan rekening bank, e-wallet, atau metode pencairan apa pun. Alokasi insentif bersifat simulasi di ledger, bukan pembayaran.</span>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export const instant = false;
