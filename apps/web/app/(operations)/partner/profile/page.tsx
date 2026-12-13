import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerReceipts, listPartnerBatches, partnerBatchQuery, partnerReceiptQuery } from "@/lib/partner/service";
import { updatePartnerProfileAction } from "./actions";
import { TextField } from "@/components/ui/form-field";
import { Badge, Card, Notice } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { LogoutButton } from "@/components/auth/logout-button";
import { Icon } from "@/components/public/icon";

export const metadata: Metadata = { title: "Profil Mitra" };

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value));

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => Array.from(part)[0]?.toLocaleUpperCase("id-ID") ?? "").join("") || "M";
}

export default async function PartnerProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const db = await createSupabaseServerClient();
  const partnerOrgs = viewer.memberships.filter((membership) => membership.role === "PARTNER");

  const [profile, accepted, rejected, collection, processing, authUser] = await Promise.all([
    db.from("profiles").select("display_name,city,created_at").eq("id", viewer.userId).maybeSingle(),
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100, result: "ACCEPTED" })).catch(() => null),
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100, result: "REJECTED" })).catch(() => null),
    listPartnerBatches(db, "collection", partnerBatchQuery.parse({ limit: 100 })).catch(() => null),
    listPartnerBatches(db, "processing", partnerBatchQuery.parse({ limit: 100 })).catch(() => null),
    db.auth.getUser().catch(() => null),
  ]);

  const displayName = profile?.data?.display_name ?? viewer.displayName;
  const city = profile?.data?.city ?? "";
  const joinedAt = profile?.data?.created_at ? dateLabel(profile.data.created_at) : null;
  const emailVerified = !!authUser?.data?.user?.email_confirmed_at;
  const memberRef = `#MITRA-${viewer.userId.slice(0, 8).toUpperCase()}`;
  const acceptedCount = accepted?.items.length ?? 0;
  const rejectedCount = rejected?.items.length ?? 0;

  return <div className="consumer-home">
    <header className="grid gap-2">
      <Badge tone="demo">Profil mitra · data demo</Badge>
      <h1>Profil & Organisasi Mitra</h1>
      <p className="ui-muted max-w-2xl">Kelola identitas akun dan lihat organisasi PARTNER yang Anda wakili. Hanya nama dan kota yang dapat diubah; peran dan organisasi diprovisi admin.</p>
    </header>

    {params.saved ? <Notice tone="success">Perubahan profil tersimpan.</Notice> : null}
    {params.error === "validation" ? <Notice tone="warning" role="alert">Periksa kembali nama pengguna (1–80 karakter) dan kota.</Notice> : null}
    {params.error === "failed" ? <Notice tone="danger" role="alert">Perubahan gagal disimpan. Coba lagi.</Notice> : null}

    <div className="consumer-profile-grid">
      <section className="profile-card" aria-label="Ringkasan akun dan aktivitas mitra">
        <span className="profile-topbar" aria-hidden="true" />
        <div className="profile-card-inner">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-16 flex-none place-items-center rounded-full bg-[var(--color-brand)] font-heading text-xl font-bold text-white" aria-hidden="true">{initials(displayName)}</span>
            <div className="grid min-w-0 gap-1">
              <p className="font-heading text-xl font-bold">{displayName}</p>
              <p className="ui-field-hint truncate">{viewer.email ?? "Tanpa email"}</p>
              <p className="ui-field-hint font-heading font-semibold text-[var(--color-brand)]">ID Mitra: {memberRef}</p>
            </div>
          </div>

          <div className="grid gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
            <p className="font-heading text-sm font-bold">Organisasi PARTNER</p>
            {partnerOrgs.length === 0 ? <p className="ui-field-hint">Belum ditugaskan ke organisasi mitra.</p>
              : <ul className="grid gap-2">{partnerOrgs.map((org) => <li key={org.orgId} className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] p-3">
                <span className="text-sm font-semibold">{org.orgName}</span><Badge tone="success">PARTNER</Badge>
              </li>)}</ul>}
            <p className="ui-field-hint">Pengumpulan dan pengolahan adalah organisasi PARTNER terpisah; akses selalu dibatasi per organisasi.</p>
          </div>

          <div className="grid gap-3">
            <h2 className="text-base">Ringkasan Aktivitas</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="check" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{accepted ? acceptedCount : "—"}</p>
                <p className="ui-field-hint">Setoran diterima</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="scale" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{rejected ? rejectedCount : "—"}</p>
                <p className="ui-field-hint">Setoran ditolak</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="box" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{collection ? collection.items.length : "—"}</p>
                <p className="ui-field-hint">Batch pengumpulan</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="recycle" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{processing ? processing.items.length : "—"}</p>
                <p className="ui-field-hint">Batch pengolahan</p>
              </div>
            </div>
          </div>

          <p className="ui-field-hint flex items-start gap-2 border-t border-[var(--color-border)] pt-4">
            <Icon name="shield" size={16} className="mt-0.5 flex-none text-[var(--color-brand)]" />
            Angka dihitung dari verifikasi dan batch organisasi Anda. Tidak ada data rekening, KTP, atau pencairan yang disimpan.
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
            <p className="ui-field-hint">Nama dan kota menyimpan perubahan langsung ke profil akun Anda melalui kebijakan RLS.</p>
          </div>
          <form action={updatePartnerProfileAction} className="mt-4 grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="display_name" name="display_name" label="Nama Pengguna" required defaultValue={displayName} maxLength={80} autoComplete="name" />
              <TextField id="email" name="email" label="Email Terdaftar" defaultValue={viewer.email ?? ""} disabled hint={emailVerified ? "Email terverifikasi" : "Email belum terverifikasi"} />
              <TextField id="city" name="city" label="Kota Operasional" defaultValue={city} maxLength={80} placeholder="Mis. Bandung" autoComplete="address-level2" />
              <TextField id="member_ref" label="ID Mitra" defaultValue={memberRef} disabled hint="Pengenal akun, tidak dapat diubah" />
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
          <div className="ui-actions mt-4"><LogoutButton variant="danger" icon /></div>
          <p className="ui-field-hint mt-3">Peran dan organisasi mitra hanya dapat diubah admin melalui tooling tepercaya. Demo ini tidak menyimpan rekening bank atau metode pencairan.</p>
        </Card>
      </div>
    </div>
  </div>;
}

export const instant = false;