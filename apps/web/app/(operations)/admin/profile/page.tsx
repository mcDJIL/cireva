import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { adminClaimQuery, adminPageQuery, listAdminClaims, listAdminOrganizations, listAdminUsers, summarizeClaims } from "@/lib/admin/service";
import { updateAdminProfileAction } from "./actions";
import { TextField } from "@/components/ui/form-field";
import { Badge, Card, Notice } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { LogoutButton } from "@/components/auth/logout-button";
import { Icon } from "@/components/public/icon";

export const metadata: Metadata = { title: "Profil Staf" };

const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(new Date(value));

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => Array.from(part)[0]?.toLocaleUpperCase("id-ID") ?? "").join("") || "A";
}

export default async function AdminProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const viewer = await requireRole(["ADMIN"]);
  if (!viewer) return <AccessDenied />;
  const params = await searchParams;
  const db = await createSupabaseServerClient();

  const [profile, queue, users, orgs, authUser] = await Promise.all([
    db.from("profiles").select("display_name,city,created_at").eq("id", viewer.userId).maybeSingle(),
    listAdminClaims(db, adminClaimQuery.parse({ limit: 100, status: "REVIEW_REQUIRED" })).catch(() => null),
    listAdminUsers(db, adminPageQuery.parse({ limit: 100 })).catch(() => null),
    listAdminOrganizations(db, adminPageQuery.parse({ limit: 100 })).catch(() => null),
    db.auth.getUser().catch(() => null),
  ]);

  const displayName = profile?.data?.display_name ?? viewer.displayName;
  const city = profile?.data?.city ?? "";
  const joinedAt = profile?.data?.created_at ? dateLabel(profile.data.created_at) : null;
  const emailVerified = !!authUser?.data?.user?.email_confirmed_at;
  const memberRef = `#STAFF-${viewer.userId.slice(0, 8).toUpperCase()}`;
  const queueSummary = summarizeClaims(queue?.items ?? []);
  const activeOrgs = (orgs?.items ?? []).filter((org) => org.active).length;

  return <div className="consumer-home">
    <header className="grid gap-2">
      <Badge tone="demo">Profil staf internal · data demo</Badge>
      <h1>Profil & Kapabilitas Staf</h1>
      <p className="ui-muted max-w-2xl">Kelola identitas akun dan lihat kapabilitas staf. Hanya nama dan kota yang dapat diubah; peran staf diprovisi lewat tooling tepercaya.</p>
    </header>

    {params.saved ? <Notice tone="success">Perubahan profil tersimpan.</Notice> : null}
    {params.error === "validation" ? <Notice tone="warning" role="alert">Periksa kembali nama pengguna (1–80 karakter) dan kota.</Notice> : null}
    {params.error === "failed" ? <Notice tone="danger" role="alert">Perubahan gagal disimpan. Coba lagi.</Notice> : null}

    <div className="consumer-profile-grid">
      <section className="profile-card" aria-label="Ringkasan akun staf">
        <span className="profile-topbar" aria-hidden="true" />
        <div className="profile-card-inner">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-16 flex-none place-items-center rounded-full bg-[var(--color-brand)] font-heading text-xl font-bold text-white" aria-hidden="true">{initials(displayName)}</span>
            <div className="grid min-w-0 gap-1">
              <p className="font-heading text-xl font-bold">{displayName}</p>
              <p className="ui-field-hint truncate">{viewer.email ?? "Tanpa email"}</p>
              <p className="ui-field-hint font-heading font-semibold text-[var(--color-brand)]">ID Staf: {memberRef}</p>
            </div>
          </div>

          <div className="grid gap-2 rounded-[var(--radius-control)] border border-[#f59e0b55] bg-[var(--color-warning-bg)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-sm font-bold">Kapabilitas staf</p>
              <Badge tone="warning">ADMIN</Badge>
            </div>
            <p className="ui-field-hint">{viewer.staffRoles.length > 0 ? viewer.staffRoles.join(", ") : "Tidak ada peran staf"}. Meninjau klaim manual, memantau operasional, dan mengelola status organisasi; tidak memberi poin atau alokasi reward langsung.</p>
          </div>

          <div className="grid gap-3">
            <h2 className="text-base">Ringkasan Operasional</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="eye" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{queue ? queueSummary.awaitingReview : "—"}</p>
                <p className="ui-field-hint">Antrean tinjauan</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="user" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{users ? users.items.length : "—"}</p>
                <p className="ui-field-hint">Pengguna terbaca</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="box" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold tabular-nums">{orgs ? activeOrgs : "—"}</p>
                <p className="ui-field-hint">Organisasi aktif</p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-mint)] p-4">
                <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="shield" size={16} /></span>
                <p className="font-heading mt-2 text-lg font-bold">Read-only</p>
                <p className="ui-field-hint">Tanpa alokasi reward</p>
              </div>
            </div>
          </div>

          <p className="ui-field-hint flex items-start gap-2 border-t border-[var(--color-border)] pt-4">
            <Icon name="lock" size={16} className="mt-0.5 flex-none text-[var(--color-brand)]" />
            Konsol internal tidak mengubah ledger, poin, atau reward. Satu-satunya tulis adalah status organisasi yang tercatat append-only.
          </p>
        </div>
      </section>

      <div className="grid content-start gap-4">
        <Card aria-label="Informasi akun dan domisili">
          <div className="grid gap-1">
            <h2 className="flex flex-wrap items-center gap-2 text-base">
              <span className="grid size-9 place-items-center rounded-[var(--radius-control)] bg-[var(--color-success-bg)] text-[var(--color-brand)]" aria-hidden="true"><Icon name="user" size={16} /></span>
              Informasi Akun
            </h2>
            <p className="ui-field-hint">Nama dan kota menyimpan perubahan langsung ke profil akun Anda melalui kebijakan RLS.</p>
          </div>
          <form action={updateAdminProfileAction} className="mt-4 grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="display_name" name="display_name" label="Nama Pengguna" required defaultValue={displayName} maxLength={80} autoComplete="name" />
              <TextField id="email" name="email" label="Email Terdaftar" defaultValue={viewer.email ?? ""} disabled hint={emailVerified ? "Email terverifikasi" : "Email belum terverifikasi"} />
              <TextField id="city" name="city" label="Kota" defaultValue={city} maxLength={80} placeholder="Mis. Jakarta" autoComplete="address-level2" />
              <TextField id="member_ref" label="ID Staf" defaultValue={memberRef} disabled hint="Pengenal akun, tidak dapat diubah" />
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
          <p className="ui-field-hint mt-3">Peran staf hanya dapat diubah admin melalui tooling tepercaya. Demo ini tidak menyimpan rekening bank atau metode pencairan.</p>
        </Card>
      </div>
    </div>
  </div>;
}

export const instant = false;