import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWalletSummary, countConsumerClaims, COLLECTED_STATUSES, RUNNING_STATUSES } from "@/lib/wallet/service";
import { updateProfileAction } from "./actions";
import { TextField } from "@/components/ui/form-field";
import { Badge, Card, Notice } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { LogoutButton } from "@/components/auth/logout-button";
import { Icon } from "@/components/public/icon";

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

  return <div className="consumer-home">
    <header className="grid gap-2">
      <Badge tone="demo">Profil akun demo</Badge>
      <h1>Profil & Status Akun</h1>
      <p className="ui-muted max-w-2xl">Kelola identitas akun dan pantau ringkasan aktivitas setoran Anda. Hanya nama dan kota yang dapat diubah; tanpa data bank atau KTP.</p>
    </header>

    {params.saved ? <Notice tone="success">Perubahan profil tersimpan.</Notice> : null}
    {params.error === "validation" ? <Notice tone="warning" role="alert">Periksa kembali nama pengguna (1–80 karakter) dan kota.</Notice> : null}
    {params.error === "failed" ? <Notice tone="danger" role="alert">Perubahan gagal disimpan. Coba lagi.</Notice> : null}

    <div className="consumer-profile-grid">
      <section className="profile-card" aria-label="Ringkasan akun dan aktivitas">
        <span className="profile-topbar" aria-hidden="true" />
        <div className="profile-card-inner">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-16 flex-none place-items-center rounded-full bg-[var(--color-brand)] font-heading text-xl font-bold text-white" aria-hidden="true">{initials(displayName)}</span>
            <div className="grid min-w-0 gap-1">
              <p className="font-heading text-xl font-bold">{displayName}</p>
              <p className="ui-field-hint truncate">{viewer.email ?? "Tanpa email"}</p>
              <p className="ui-field-hint font-heading font-semibold text-[var(--color-brand)]">ID Anggota: {memberRef}</p>
            </div>
          </div>

          <div className="rounded-[var(--radius-control)] border border-[#f59e0b55] bg-[var(--color-warning-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-sm font-bold">Saldo poin demo</p>
              <Badge tone="demo">Simulasi</Badge>
            </div>
            {wallet ? <>
              <p className="font-heading text-3xl font-extrabold tabular-nums">{points(wallet.final_points)} <span className="text-sm font-bold text-[var(--color-brand)]">poin final</span></p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#f59e0b33]" role="presentation">
                <div className="h-full rounded-full bg-[var(--color-accent-end)]" style={{ width: `${share}%` }} />
              </div>
              <p className="ui-field-hint mt-2">{points(wallet.pending_points)} poin tertunda menunggu verifikasi fisik mitra · belum bisa ditukar.</p>
            </> : <span className="ui-skeleton !my-2 !w-40" aria-hidden="true" />}
          </div>

          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base">Ringkasan Aktivitas</h2>
              <Badge tone="success">{collected ?? "—"} diterima</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="scan" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{totals ?? "—"}</p>
                <p className="ui-field-hint">Kemasan dipindai</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="recycle" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{collected ?? "—"}</p>
                <p className="ui-field-hint">Diterima mitra</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="bolt" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{running ?? "—"}</p>
                <p className="ui-field-hint">Sedang berjalan</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="doc" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{ended ?? "—"}</p>
                <p className="ui-field-hint">Ditolak / kedaluwarsa</p>
              </div>
            </div>
          </div>

          <p className="ui-field-hint flex items-start gap-2 border-t border-[var(--color-border)] pt-4">
            <Icon name="check" size={16} className="mt-0.5 flex-none text-[var(--color-brand)]" />
            Progres ini dihitung dari ledger dan klaim akun Anda sendiri. Lencana, tier, dan reputasi tersimulasi tidak ditampilkan karena belum ada backendnya.
          </p>
        </div>
      </section>

      <div className="grid content-start gap-4">
        <Card aria-label="Informasi akun dan domisili">
          <div className="grid gap-1">
            <h2 className="flex flex-wrap items-center gap-2 text-base">
              <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="user" size={16} /></span>
              Informasi Akun & Domisili
            </h2>
            <p className="ui-field-hint">Nama dan kota menyimpan perubahan langsung ke profil Supabase akun Anda melalui kebijakan RLS.</p>
          </div>
          <form action={updateProfileAction} className="mt-4 grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="display_name" name="display_name" label="Nama Pengguna" required defaultValue={displayName} maxLength={80} autoComplete="name" />
              <TextField id="email" name="email" label="Email Terdaftar" defaultValue={viewer.email ?? ""} disabled hint={emailVerified ? "Email terverifikasi" : "Email belum terverifikasi"} />
              <TextField id="city" name="city" label="Kota Domisili" defaultValue={city} maxLength={80} placeholder="Mis. Surabaya" autoComplete="address-level2" />
              <TextField id="member_ref" label="ID Anggota" defaultValue={memberRef} disabled hint="Pengenal akun, tidak dapat diubah" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="ui-field-hint">{joinedAt ? `Bergabung ${joinedAt} WIB` : null}</p>
              <SubmitButton loadingLabel="Menyimpan…">Simpan Perubahan</SubmitButton>
            </div>
          </form>
        </Card>

        <Card aria-label="Keamanan akun">
          <h2 className="flex flex-wrap items-center gap-2 text-base">
            <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-warning-bg)] text-[var(--color-warning)]" aria-hidden="true"><Icon name="lock" size={16} /></span>
            Keamanan Akun
          </h2>
          <div className="ui-actions mt-4">
            <LogoutButton variant="danger" icon />
          </div>
          <p className="ui-field-hint mt-3">Demo ini tidak menyimpan rekening bank, e-wallet, atau metode pencairan apa pun. Alokasi insentif bersifat simulasi di ledger, bukan pembayaran.</p>
        </Card>
      </div>
    </div>
  </div>;
}

export const instant = false;
