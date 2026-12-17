# Cireva

**Circular Economy, Reimagined.** Platform ekonomi sirkular terverifikasi untuk kemasan skincare lokal — TECHCOMFEST 2027, subtheme Economy & Digital Empowerment (SDG 8).

| Karya | Tautan |
|---|---|
| Web (hosted, HTTPS) | <https://cireva.site> |
| Source code | <https://github.com/mcDJIL/cireva> |
| Video demo | <https://drive.google.com/drive/folders/1ZmECdsQ1w0pbZ0SnUDqxsrag45bpJF3X?usp=sharing> |

## Apa yang dibangun

Vertical slice nyata (bukan mockup) alur **pindai → konfirmasi → verifikasi fisik → batch → pengolahan → recovery → pembagian ekonomi**:

- **Konsumen** — pindai kemasan kosong (kamera/unggah), AI menyarankan SKU (tanpa klaim keyakinan persentase; hasil tidak pasti masuk tinjauan manual), konfirmasi klaim (klaim 24 jam, QR 30 menit), QR untuk setoran, riwayat, grafik aktivitas, tukar reward.
- **Partner (kumpul + olah, satu organisasi)** — verifikasi fisik dengan timbang gram + checklist, penerimaan menghasilkan tepat lima catatan ledger atomik, pembentukan batch (satu brand + satu material), bukti recovery privat, hasil sebagian dilaporkan jujur.
- **Brand** — metrik sirkulasi dari data nyata, kelola alokasi insentif (tarif append-only per versi), top-up dana demo, ledger ter-redaksi, ekspor CSV ter-cakup.
- **Admin (staf)** — antrean review AI, review pengajuan kemitraan, monitor klaim/user/organisasi, audit trail.

### Halaman kemitraan (`/kemitraan`)

Halaman publik `/kemitraan` adalah jalur resmi bagi brand dan partner untuk mendaftar: pengajuan dikirim sebagai `organization_applications`, lalu direview dan disetujui oleh ADMIN melalui dashboard admin. Setelah disetujui, akun organisasi beserta membership rolenya diprovisikan oleh staf — akun BRAND/PARTNER tidak bisa didapat lewat registrasi mandiri (self-grant ditolak di level database).

Invarian yang ditegakkan database (RLS default-deny + RPC transaksional): tidak ada poin sebelum penerimaan fisik; verifikasi + lima catatan ledger + komitmen budget + audit + idempotensi dalam **satu transaksi PostgreSQL**; replay tidak pernah mengkredit dua kali; budget kurang berarti tolak total, tanpa partial write; semua nilai finansial adalah **simulasi berlabel demo**.

## Akun demo (semua data sintetis berlabel demo)

Semua akun memakai password yang sama: `MYtc6MRVALvmbf7hqmU2Ad03`

| Email | Peran | Dashboard |
|---|---|---|
| `konsumen@cireva.test` | CONSUMER (konsumen) | `/app` |
| `brand.a@cireva.test` | BRAND (Brand A) | `/brand` |
| `brand.b@cireva.test` | BRAND (Brand B) | `/brand` |
| `partner.a@cireva.test` | PARTNER (partner) | `/partner` |
| `admin@cireva.test` | ADMIN (staf) | `/admin` |

## Stack

- Next.js 16 (App Router, Turbopack, `proxy.ts`) + React 19 + TypeScript strict
- Tailwind CSS 4
- Supabase Auth + PostgreSQL + RLS (Storage privat dengan signed URL)
- Vision adapter server-side: gateway OpenAI-compatible (InferHub `glm-5.3-flash`, terpilih tim)
- Deploy: Docker + nginx + Let's Encrypt di VPS
- npm workspaces sebagai monorepo

## Struktur repository

```text
cireva/
  apps/web/
    app/(public)/        # landing, cara-kerja, fitur, bisnis, kalkulator, kemitraan, auth
    app/(consumer)/      # /app: scan, history, rewards, profile
    app/(brand)/         # /brand: metrik, sirkulasi, ledger
    app/(operations)/    # /partner + /admin (dashboard operasional)
    app/api/v1/          # REST API (claims, reviews, partner, brand, admin, rewards, wallet)
    components/          # komponen shared, shell per peran, forms
    lib/auth/            # resolusi viewer dan role dari database
    lib/vision/          # adapter vision server-side
    lib/db/types.ts      # tipe Supabase generated dari migrations
    proxy.ts             # refresh sesi + CSP/security headers + guard route
  scripts/               # seed auth/demo/rewards, smoke test, E2E runner
  supabase/
    migrations/          # 001-014 schema + RLS + RPC
    seed.sql             # organisasi, SKU, drop point, kampanye, rate, funding demo
  services/vision/       # service vision lokal opsional (CLIP)
  tests/
    unit/                # unit test logika murni
    integration/         # RLS/DB tests pada cluster Postgres sementara
    e2e/                 # Playwright: fungsional, kontrak API, responsive, security
```

## Setup lokal

Prasyarat: Node.js >= 20.9 dan npm 10. Untuk migration remote, sediakan `SUPABASE_DB_URL` atau project yang sudah di-link ke Supabase CLI. Untuk `npm run test:db`, PostgreSQL binaries (`initdb`, `pg_ctl`, `psql`) harus tersedia; Docker tidak diperlukan.

```bash
npm install
cp .env.example apps/web/.env.local   # isi URL + anon key Supabase
cp .env.example .env                  # isi service-role key dan SUPABASE_DB_URL untuk script
npm run dev                           # http://localhost:3000
```

Next.js memuat `.env.local` dari `apps/web`; script Node memuat `.env` dari root. Jangan commit nilai rahasia. `.env*` diabaikan kecuali `.env.example`.

### Migration dan seed

Dengan project remote/dev:

```bash
npx supabase db push --remote="$SUPABASE_DB_URL" --yes --include-all
psql "$SUPABASE_DB_URL" -f supabase/seed.sql
npm run seed:auth
npm run seed:demo-flow     # opsional: isi alur demo (scan→accept→batch→recovery) berlabel demo
```

Dengan Supabase lokal (butuh Docker):

```bash
npx supabase start
npx supabase db reset        # migrations + seed.sql
npm run seed:auth            # arahkan .env ke URL/keys lokal dari `supabase status`
```

`npm run seed:auth` membuat akun demo dan membership melalui service role. Script menolak berjalan tanpa flag `--demo`, tidak pernah mencetak service-role key, dan memakai `SEED_PASSWORD` bila diisi. Semua skrip seed idempoten dan menandai data demo secara eksplisit.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan di `apps/web` |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | ESLint untuk `apps/web` |
| `npm run typecheck` | `next typegen` lalu `tsc --noEmit` |
| `npm run test:db` | Buat cluster PostgreSQL sementara, terapkan migrations, jalankan DB/RLS tests |
| `npm run test:unit` | Unit test logika murni (vision, QR, finance, DTO) |
| `npm run e2e` | Playwright E2E penuh pada production build |
| `npm run e2e:public` | Playwright hanya halaman publik |
| `npm run vision:serve` | Jalankan service vision lokal di `127.0.0.1:8787` |
| `npm run smoke:vision` | Satu panggilan nyata ke provider vision aktif |
| `npm run db:types` | Regenerasi `apps/web/lib/db/types.ts` dari migrations |
| `npm run verify:remote` | Verifikasi trigger profil, login, dan isolasi RLS pada project remote |
| `npm run seed:auth` | Provision akun, membership, dan staff role demo |
| `npm run seed:demo-flow` | Isi alur demo end-to-end berlabel demo |
| `npm run seed:ready` | Siapkan batch siap proses untuk demo partner |
| `npm run seed:rewards` | Saldo poin konsumen demo |

## Keamanan dan otorisasi

- Empat peran saja: CONSUMER, BRAND, PARTNER, ADMIN. Registrasi publik hanya consumer; role lain diprovisi service-role dan mismatch role/org ditolak trigger database.
- RLS default-deny: profil milik sendiri, organisasi hanya untuk member, raw claims/batches/ledger consumer tidak bisa dibaca lintas tenant. Self-grant ditolak grant + policy + trigger.
- Sesuatu yang berubah nilai (verifikasi, poin, budget, settlement) berjalan dalam RPC transaksional dengan idempotency receipt; ledger append-only (UPDATE/DELETE ditolak untuk semua role).
- Rate append-only per versi (field moneter + `effective_at` immutable); funding hanya `DEMO_FUNDING`; `funded_rp` selalu sama dengan `SUM(DEMO_FUNDING)` lewat view rekonsiliasi.
- Upload: ≤5 MB, decode ulang sharp, strip metadata, bucket privat + signed URL 60 detik ber-scope RLS; URL publik storage mengembalikan non-200 (teruji).
- Security headers (CSP ketat, frame-ancestors none, HSTS via nginx), Origin + Idempotency-Key pada semua mutasi, kamera hanya via HTTPS.
- Audit keamanan: tanpa temuan High/Critical; 1 Medium + 1 Low diperbaiki, 1 Low accepted risk terdokumentasi.

## Status verifikasi

- DB/integrasi: `npm run test:db` 97/97; unit: 53/53; remote auth/RLS hosted: 10/10.
- E2E Playwright (chromium + mobile Pixel 5, production build + hosted Supabase): fungsional 102/102, responsive 38/38, kontrak HTTP API 28/28, security boundary 5/5.
- Build, typecheck, lint: lulus tanpa error.
- Aplikasi ter-hosting HTTPS di <https://cireva.site> (deploy Docker + nginx).

## Batasan yang diakui terbuka

- Akurasi model vision pada kemasan fisik belum dikalibrasi pada held-out samples; confidence model self-report dan tidak pernah ditampilkan sebagai persentase — jalur tinjauan manual selalu tersedia.
- `getUserMedia`/`BarcodeDetector` tanpa deteksi liveness; QR hanya kode43 256-bit server-side dengan TTL 30 menit.
- Kamera QR dan round-trip vision provider tidak diotomasi di E2E (headless tanpa kamera; hemat kuota provider) — diuji manual/fallback.
- Semua nilai finansial adalah simulasi; bukan klaim kepatuhan EPR tersertifikasi; return rate tanpa denominasi distribusi tidak diklaim.

## Prinsip yang tidak boleh dilanggar

Scan bukan pengembalian, pengembalian bukan daur ulang. Tidak ada poin sebelum penerimaan fisik. Tidak ada hasil AI, metrik, atau transaksi palsu. Semua nilai finansial adalah simulasi.
