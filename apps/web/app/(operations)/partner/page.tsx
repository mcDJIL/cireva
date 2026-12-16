import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { listPartnerReceipts, listPartnerBatches, partnerReceiptQuery, partnerBatchQuery } from "@/lib/partner/service";
import { brandPeriods } from "@/lib/brand/period";
import { Badge } from "@/components/ui/card";
import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/public/icon";
import { EmptyState, IconTile, Panel, StatCard } from "@/components/consumer/ui";
import { MATERIAL_LABEL, grams, wib, last7WibDays, wibDayKey } from "@/components/partner/labels";
import { BatchStatusDonut, DailyReceiptChart, MaterialBars, type DayBucket, type DonutSegment } from "@/components/partner/charts";

export const metadata: Metadata = { title: "Portal Mitra" };

function PartnerWelcomeArt() {
  return (
    <div className="relative hidden h-28 w-52 flex-none items-center justify-center sm:flex" aria-hidden="true">
      <span className="absolute left-10 size-24 rounded-full bg-[#85f8c440] blur-2xl" />
      <span className="absolute right-4 size-16 rounded-full bg-[#ffdcc366] blur-xl" />
      <svg viewBox="0 0 160 96" className="animate-float relative h-24 w-40 drop-shadow-[0_10px_18px_rgba(2,21,13,0.12)]">
        <path d="M22 74C26 42 46 20 82 12c6 28-2 54-28 68-12 4-22 2-32-6Z" fill="#10b981" />
        <path d="M34 68c12-22 26-36 44-46" stroke="#d1fae5" strokeWidth="3" strokeLinecap="round" fill="none" />
        <rect x="86" y="42" width="52" height="36" rx="8" fill="#0ea5e9" />
        <path d="M86 54h52M100 42v36" stroke="#e0f2fe" strokeWidth="3" />
        <circle cx="120" cy="30" r="15" fill="#fbbf24" stroke="#f59e0b" strokeWidth="3" />
        <path d="m114 30 4 4 8-8" stroke="#7c2d12" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </div>
  );
}

function QrHeroArt() {
  return (
    <div className="relative hidden min-h-48 place-items-center overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#02150dcc] p-5 sm:grid" aria-hidden="true">
      <span className="absolute inset-0 bg-[radial-gradient(18rem_12rem_at_50%_20%,#10b98133,transparent_70%)]" />
      <span className="corner tl" /><span className="corner tr" /><span className="corner bl" /><span className="corner br" />
      <div className="relative grid justify-items-center gap-3 text-center">
        <span className="grid size-20 place-items-center rounded-[1.5rem] border border-[#85f8c44d] bg-[#10b9811f] text-[#85f8c4]">
          <Icon name="qr" size={34} />
        </span>
        <div className="grid gap-1">
          <p className="font-heading text-sm font-bold text-white">Pindai QR, timbang, verifikasi</p>
          <p className="text-[0.6875rem] text-[#95d3ba]">Poin final &amp; ledger hanya setelah penerimaan fisik</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">Kaca</span>
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">PET</span>
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">HDPE</span>
          <span className="rounded-full bg-[#10b98133] px-2.5 py-1 text-[0.625rem] font-semibold text-[#85f8c4]">PP</span>
        </div>
      </div>
      <span className="animate-scan-line absolute inset-x-6 h-px bg-[linear-gradient(90deg,transparent,#85f8c4,transparent)]" />
    </div>
  );
}

export default async function PartnerHomePage() {
  const viewer = await requireRole(["PARTNER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const partnerOrgs = viewer.memberships.filter((membership) => membership.role === "PARTNER");
  const periods = brandPeriods();

  const [todayReceipts, available, collection, processing] = await Promise.all([
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100 })).catch(() => null),
    listPartnerReceipts(db, partnerReceiptQuery.parse({ limit: 100, unbatched: "1" })).catch(() => null),
    listPartnerBatches(db, "collection", partnerBatchQuery.parse({ limit: 100 })).catch(() => null),
    listPartnerBatches(db, "processing", partnerBatchQuery.parse({ limit: 100 })).catch(() => null),
  ]);

  const receiptItems = todayReceipts?.items ?? [];
  const accepted = receiptItems.filter((row) => row.result === "ACCEPTED");
  const rejected = receiptItems.filter((row) => row.result === "REJECTED");
  const collectedGrams = accepted.reduce((sum, row) => sum + (row.measured_weight_g ?? 0), 0);
  const availableCount = available?.items.length ?? 0;
  const receivedCount = (processing?.items ?? []).filter((batch) => batch.status === "RECEIVED").length;
  const inTransitCount = (processing?.items ?? []).filter((batch) => batch.status === "IN_TRANSIT").length;
  const recent = receiptItems.slice(0, 5);
  const processingBatches = (processing?.items ?? []).filter((batch) => ["OPEN", "IN_TRANSIT", "RECEIVED", "PARTIALLY_RECOVERED"].includes(batch.status)).slice(0, 4);

  // Last 7 WIB days of physical receipts (real server data only).
  const days = last7WibDays();
  const dayMap = new Map(days.map((day) => [day.key, day]));
  for (const row of receiptItems) {
    const bucket = dayMap.get(wibDayKey(row.verified_at));
    if (!bucket) continue;
    if (row.result === "ACCEPTED") bucket.accepted += 1;
    else bucket.rejected += 1;
  }

  // Accepted material weight (grams) for the composition bars.
  const materialMap = new Map<string, number>();
  for (const row of accepted) {
    const key = row.material_category ?? "UNKNOWN";
    materialMap.set(key, (materialMap.get(key) ?? 0) + (row.measured_weight_g ?? 0));
  }
  const materials = [...materialMap.entries()]
    .map(([key, value]) => ({ label: MATERIAL_LABEL[key] ?? key, grams: value }))
    .filter((item) => item.grams > 0)
    .sort((a, b) => b.grams - a.grams)
    .slice(0, 4);

  // Unified batch status distribution (collection + processing scopes share partner orgs).
  const allBatches = new Map<string, { status: string }>();
  for (const batch of [...(collection?.items ?? []), ...(processing?.items ?? [])]) allBatches.set(batch.batch_id, batch);
  const batchList = [...allBatches.values()];
  const countStatus = (statuses: string[]) => batchList.filter((batch) => statuses.includes(batch.status)).length;
  const segments: DonutSegment[] = [
    { label: "Persiapan", value: countStatus(["OPEN"]), color: "#94a3b8" },
    { label: "Dalam pengiriman", value: countStatus(["IN_TRANSIT"]), color: "#0ea5e9" },
    { label: "Diterima pengolah", value: countStatus(["RECEIVED"]), color: "#f59e0b" },
    { label: "Pulih", value: countStatus(["RECOVERED"]), color: "#10b981" },
    { label: "Pulih sebagian", value: countStatus(["PARTIALLY_RECOVERED"]), color: "#fbbf24" },
    { label: "Tidak pulih", value: countStatus(["NOT_RECOVERED"]), color: "#ef4444" },
  ];

  return (
    <div className="mx-auto grid w-full max-w-6xl min-w-0 grid-cols-1 gap-5 sm:gap-6">
      <section className="animate-fade-up relative overflow-hidden rounded-[1.75rem] border border-[#e2ece6] bg-white p-5 shadow-[0_14px_36px_-24px_rgba(2,21,13,0.35)] sm:p-7">
        <div className="pointer-events-none absolute -top-16 -left-10 size-48 rounded-full bg-[#10b98114] blur-2xl" aria-hidden="true" />
        <div className="relative flex items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#ecfdf5] px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#006948] uppercase">
              <span className="size-1.5 rounded-full bg-[#10b981]" aria-hidden="true" /> Ruang mitra
            </span>
            <h1 className="mt-3 font-heading text-[clamp(1.5rem,3.4vw,2rem)] leading-tight font-extrabold tracking-[-0.035em] text-[#131b2e]">
              Halo, {viewer.displayName}! <span aria-hidden="true">♻️</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#3d4a42]">
              Verifikasi QR setoran, kelola batch, dan catat pemulihan gram aktual untuk{" "}
              <strong className="font-heading font-bold text-[#006948]">{partnerOrgs[0]?.orgName ?? "organisasi mitra"}</strong>. Semua angka di ruang ini berasal dari verifikasi dan batch organisasi Anda.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="demo">Data demo</Badge>
              <Badge tone="neutral">{partnerOrgs.length} organisasi mitra</Badge>
              <span className="rounded-full bg-[#fffbeb] px-2.5 py-1 text-[0.625rem] font-bold text-[#b15f00]">Pengepul &amp; pengolah terpadu</span>
            </div>
          </div>
          <PartnerWelcomeArt />
        </div>
      </section>

      <section aria-label="Ringkasan operasional mitra" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Setoran Diterima" value={`${accepted.length} unit`} hint={`${grams(collectedGrams)} ditimbang fisik · ${rejected.length} ditolak`} icon="check" tone="emerald" delay={0} />
        <StatCard label="Siap Dibatch" value={`${availableCount} item`} hint="Diterima mitra, belum masuk batch manapun" icon="box" tone="sky" delay={80} />
        <StatCard label="Batch Pengumpulan" value={`${collection?.items.length ?? 0} batch`} hint={`${inTransitCount} dalam pengiriman ke pengolah`} icon="recycle" tone="mint" delay={140} />
        <StatCard label="Menunggu Hasil Pengolahan" value={`${receivedCount} batch`} hint="Diterima pengolah, hasil pemulihan belum dicatat" icon="spark" tone="gold" delay={200} />
      </section>

      <section className="animate-fade-up delay-100 relative overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#006948_0%,#004f35_52%,#003826_100%)] p-5 text-[#f5fff7] shadow-[0_22px_46px_-24px_rgba(0,56,38,0.8)] sm:p-8">
        <div className="pointer-events-none absolute -top-24 right-1/4 size-64 rounded-full bg-[#10b98133] blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 -left-10 size-56 rounded-full bg-[#fbbf2414] blur-3xl" aria-hidden="true" />
        <div className="relative z-10 grid gap-6 lg:grid-cols-[1.35fr_0.9fr] lg:items-center">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[0.625rem] font-bold tracking-[0.12em] text-[#85f8c4] uppercase">
              Alur setoran · poin final setelah verifikasi fisik
            </span>
            <h2 className="mt-4 font-heading text-[clamp(1.5rem,3.4vw,2.1rem)] leading-tight font-extrabold tracking-[-0.03em] text-white">
              Verifikasi QR Setoran <span className="text-gradient-gold">Kemasan</span>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#c7e6d8]">
              Buka QR konsumen, periksa kemasan secara fisik, timbang gram aktual, lalu terima atau tolak. Poin final, lima catatan ledger, dan komitmen anggaran ditulis atomik server setelah Anda mengonfirmasi.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link href="/partner/verify" className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-[linear-gradient(100deg,#fcd34d,#fbbf24,#f59e0b)] px-5 py-3 font-heading text-sm font-bold text-[#1f1500] shadow-[0_14px_28px_-12px_rgba(251,191,36,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105">
                <Icon name="qr" size={18} /> Buka Verifikasi QR <Icon name="arrow" size={16} className="transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link href="/partner/batches" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition-all duration-300 hover:bg-white/15">
                Kelola Batch Kemasan
              </Link>
            </div>
            <p className="mt-3 text-xs text-[#95d3ba]">Satu klaim satu item · satu batch satu brand dan satu kategori material.</p>
          </div>
          <QrHeroArt />
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel className="animate-fade-up delay-200 grid content-start gap-4 p-5 sm:p-6" aria-label="Tren setoran harian">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <IconTile icon="chart" tone="emerald" />
              <div>
                <h2 className="font-heading text-base font-bold text-[#131b2e]">Tren Setoran 7 Hari</h2>
                <p className="text-xs text-[#5c6b64]">Verifikasi fisik diterima dan ditolak per hari (WIB)</p>
              </div>
            </div>
            <span className="rounded-full bg-[#ecfdf5] px-2.5 py-1 text-[0.625rem] font-bold text-[#006948]">AKTUAL</span>
          </div>

          <div className="rounded-[1.25rem] border border-[#e2ece6] bg-[#f8fbf9] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="font-heading text-xs font-bold text-[#131b2e]">Setoran Masuk per Hari</p>
              <p className="text-[0.625rem] font-semibold text-[#5c6b64]">{days[0].full} – {days[days.length - 1].full}</p>
            </div>
            <DailyReceiptChart days={days} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="group flex items-center gap-3 rounded-[1.15rem] bg-[#ecfdf5] px-4 py-3 transition-transform duration-300 hover:-translate-y-0.5">
              <span className="grid size-10 flex-none place-items-center rounded-2xl bg-white text-[#006948] shadow-[0_6px_14px_-8px_rgba(0,105,72,0.6)]" aria-hidden="true"><Icon name="scale" size={18} /></span>
              <div className="min-w-0">
                <p className="font-heading text-lg leading-tight font-extrabold text-[#131b2e] tabular-nums">{grams(collectedGrams)}</p>
                <p className="truncate text-[0.6875rem] text-[#3d4a42]">Total berat diterima fisik</p>
              </div>
            </div>
            <div className="group flex items-center gap-3 rounded-[1.15rem] bg-[#eff6ff] px-4 py-3 transition-transform duration-300 hover:-translate-y-0.5">
              <span className="grid size-10 flex-none place-items-center rounded-2xl bg-white text-[#075985] shadow-[0_6px_14px_-8px_rgba(7,89,133,0.6)]" aria-hidden="true"><Icon name="box" size={18} /></span>
              <div className="min-w-0">
                <p className="font-heading text-lg leading-tight font-extrabold text-[#131b2e] tabular-nums">{availableCount} <span className="text-xs font-bold text-[#075985]">item</span></p>
                <p className="truncate text-[0.6875rem] text-[#3d4a42]">Siap dibatch sekarang</p>
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="animate-fade-up delay-300 grid content-start gap-4 p-5 sm:p-6" aria-label="Distribusi status batch dan material">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <IconTile icon="recycle" tone="sky" />
              <div>
                <h2 className="font-heading text-base font-bold text-[#131b2e]">Distribusi Batch</h2>
                <p className="text-xs text-[#5c6b64]">Status seluruh batch pengumpulan &amp; pengolahan</p>
              </div>
            </div>
            <span className="rounded-full bg-[#eff6ff] px-2.5 py-1 text-[0.625rem] font-bold text-[#075985]">{batchList.length} batch</span>
          </div>

          <BatchStatusDonut segments={segments} total={batchList.length} />

          <div className="rounded-[1.15rem] bg-[#f8fbf9] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="font-heading text-xs font-bold text-[#131b2e]">Komposisi Material Diterima</p>
              <p className="text-[0.625rem] font-semibold text-[#5c6b64]">gram fisik</p>
            </div>
            {materials.length ? (
              <MaterialBars items={materials} />
            ) : (
              <p className="rounded-xl border border-dashed border-[#cfe0d7] bg-white/60 px-3 py-4 text-center text-xs text-[#5c6b64]">
                Belum ada material diterima yang tercatat.
              </p>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel className="animate-fade-up delay-200 grid content-start gap-4 p-5 sm:p-6" aria-label="Aktivitas verifikasi terbaru">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <IconTile icon="doc" tone="emerald" />
              <div>
                <h2 className="font-heading text-base font-bold text-[#131b2e]">Aktivitas Verifikasi Terbaru</h2>
                <p className="text-xs text-[#5c6b64]">Tanda terima fisik dari titik setoran Anda</p>
              </div>
            </div>
            <Link href="/partner/verify" className="inline-flex min-h-9 items-center gap-2 rounded-full bg-[#006948] px-3.5 py-2 text-xs font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#004f35] hover:shadow-[0_10px_20px_-10px_rgba(0,105,72,0.8)]">
              <Icon name="qr" size={14} /> Verifikasi QR
            </Link>
          </div>

          {todayReceipts === null ? (
            <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman atau periksa akses organisasi mitra Anda.</p></div>
          ) : recent.length === 0 ? (
            <EmptyState icon="scan" title="Belum ada setoran" body="Setoran muncul setelah Anda memverifikasi QR konsumen di titik serah.">
              <Link href="/partner/verify" className="mt-1 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#006948] px-4 py-2 text-xs font-bold text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#004f35]">
                <Icon name="qr" size={15} /> Mulai verifikasi
              </Link>
            </EmptyState>
          ) : (
            <ul className="grid min-w-0 grid-cols-1 gap-2.5">
              {recent.map((row, index) => (
                <li key={row.claim_id} className="min-w-0 animate-fade-up" style={{ animationDelay: `${220 + index * 50}ms` }}>
                  <div className="group flex flex-wrap items-center justify-between gap-3 rounded-[1.1rem] border border-[#e2ece6] bg-[#fbfdfc] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b98166] hover:bg-white hover:shadow-[0_12px_24px_-18px_rgba(2,21,13,0.4)]">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className={`grid size-10 flex-none place-items-center rounded-xl transition-transform duration-300 group-hover:scale-105 ${row.result === "ACCEPTED" ? "bg-[#ecfdf5] text-[#006948]" : "bg-[#fff1f1] text-[#a82828]"}`} aria-hidden="true">
                        <Icon name={row.result === "ACCEPTED" ? "check" : "scale"} size={17} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-heading text-sm font-bold text-[#131b2e]">{row.product_name} <span className="font-sans text-xs font-medium text-[#5c6b64]">· {row.brand_name}</span></p>
                        <p className="mt-0.5 truncate text-[0.6875rem] text-[#5c6b64]">
                          {row.result === "ACCEPTED" ? `${grams(row.measured_weight_g)} · ${MATERIAL_LABEL[row.material_category ?? "UNKNOWN"]}` : "Ditolak"} · {wib(row.verified_at)} WIB
                        </p>
                      </div>
                    </div>
                    <Badge tone={row.result === "ACCEPTED" ? "success" : "danger"}>{row.result === "ACCEPTED" ? (row.batch_id ? "Dibatch" : "Siap batch") : "Ditolak"}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-1 grid gap-3 rounded-[1.15rem] border border-[#e2ece6] bg-[#f8fbf9] p-4 sm:grid-cols-3">
            {[
              { no: "01", title: "Pindai QR", body: "Buka QR konsumen, cek klaim dan titik setoran di server." },
              { no: "02", title: "Periksa fisik", body: "Pastikan kemasan kosong, bersih, dan sesuai material." },
              { no: "03", title: "Timbang & catat", body: "Terima atau tolak; poin dan ledger ditulis atomik." },
            ].map((step) => (
              <div key={step.no} className="flex gap-3">
                <span className="grid size-7 flex-none place-items-center rounded-full bg-[#006948] font-heading text-[0.625rem] font-bold text-white">{step.no}</span>
                <div className="min-w-0">
                  <p className="font-heading text-xs font-bold text-[#131b2e]">{step.title}</p>
                  <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-[#5c6b64]">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="animate-fade-up delay-300 grid content-start gap-4 p-5 sm:p-6" aria-label="Batch dalam pengolahan">
          <div className="flex items-center gap-3">
            <IconTile icon="recycle" tone="gold" />
            <div>
              <h2 className="font-heading text-base font-bold text-[#131b2e]">Batch Dalam Pengolahan</h2>
              <p className="text-xs text-[#5c6b64]">Hasil bersifat per batch, bukan per botol</p>
            </div>
          </div>

          {processing === null ? (
            <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">Coba muat ulang halaman.</p></div>
          ) : processingBatches.length === 0 ? (
            <EmptyState icon="box" title="Tidak ada batch berjalan" body="Batch yang dikirim ke pengolah akan tampil di sini beserta status pemulihannya." />
          ) : (
            <ul className="grid gap-2.5">
              {processingBatches.map((batch, index) => (
                <li key={batch.batch_id} className="animate-fade-up grid gap-2 rounded-[1.1rem] border border-[#e2ece6] bg-[#fbfdfc] p-3.5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b98166] hover:bg-white hover:shadow-[0_12px_24px_-18px_rgba(2,21,13,0.4)]" style={{ animationDelay: `${260 + index * 60}ms` }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-heading text-sm font-bold text-[#131b2e]">#{batch.batch_id.slice(0, 8)}</p>
                    <StatusChip kind="batch" status={batch.status} />
                  </div>
                  <p className="text-[0.6875rem] text-[#5c6b64]">{MATERIAL_LABEL[batch.material_category] ?? batch.material_category} · {batch.item_count} unit · {grams(batch.collected_weight_g)} terkumpul</p>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-auto flex flex-wrap gap-2">
            <Link href="/partner/batches" className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full border border-[#cfe0d7] bg-white px-4 py-2 text-xs font-bold text-[#006948] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5]">
              <Icon name="box" size={15} /> Batch Kemasan
            </Link>
            <Link href="/partner/processing" className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full border border-[#cfe0d7] bg-white px-4 py-2 text-xs font-bold text-[#006948] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#10b981] hover:bg-[#ecfdf5]">
              <Icon name="recycle" size={15} /> Pengolahan
            </Link>
          </div>
          <p className="text-[0.6875rem] leading-relaxed text-[#5c6b64]">Periode ringkasan: {wib(`${periods.current.from}T00:00:00+07:00`)} WIB. Angka rupiah dan poin bersifat program.</p>
        </Panel>
      </div>
    </div>
  );
}

export const instant = false;
