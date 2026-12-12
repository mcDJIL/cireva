# Cireva

**Circular Economy, Reimagined.** Platform ekonomi sirkular terverifikasi untuk kemasan skincare lokal — TECHCOMFEST 2027, subtheme Economy & Digital Empowerment (SDG 8).

> Status: T04 implemented (autentikasi, schema organisasi, RLS default-deny). Migrations dan seed sudah diterapkan ke project Supabase remote; `npm run test:db` 13/13 dan `npm run verify:remote` 8/8 lulus. Belum ada alur klaim, scan, QR, atau dashboard. Aplikasi belum dideploy.

## Baseline dokumentasi

- Baseline v1.1 — 12 Desember 2026 (WIB). Deadline resmi 18 Desember 2026 23.59 WIB; target submit internal 18.00 WIB.
- Implementasi harus diverifikasi dengan test dan bukti, bukan klaim.
- Konfirmasi kelayakan tim, hak desain, dan interpretasi rulebook (T01) adalah tanggung jawab tim dan belum diverifikasi di repository ini.

## Stack

- Next.js 16 (App Router, Turbopack, `proxy.ts`) + React 19 + TypeScript strict
- Tailwind CSS 4
- Supabase Auth + PostgreSQL + RLS (private Storage menyusul)
- npm workspaces sebagai monorepo

## Struktur repository

```text
cireva/
  apps/web/
    app/                 # route, layout, auth actions, halaman per peran
    components/auth/     # form, shell, access-denied, logout
    lib/auth/            # resolusi viewer dan role dari database
    lib/db/types.ts      # tipe Supabase generated dari migrations
    lib/supabase/        # server client, env, session refresh
    proxy.ts             # refresh sesi + guard route
  scripts/               # seed auth, smoke test, harness test DB
  supabase/
    migrations/          # 001 schema + 001 RLS
    seed.sql             # organisasi demo
    config.jsonc         # konfigurasi Supabase CLI
  tests/
    integration/         # RLS isolation tests
    sql/                 # bootstrap Supabase-compatible untuk test lokal
  .env.example           # nama variabel saja, tanpa nilai rahasia
  package.json           # workspace root dan script delegasi
```

## Setup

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
```

Dengan Supabase lokal (butuh Docker):

```bash
npx supabase start
npx supabase db reset        # migrations + seed.sql
npm run seed:auth            # arahkan .env ke URL/keys lokal dari `supabase status`
```

`npm run seed:auth` membuat akun demo dan membership melalui service role. Script menolak berjalan tanpa flag `--demo`, tidak pernah mencetak service-role key, dan memakai `SEED_PASSWORD` bila diisi; jika tidak, password acak dicetak sekali.

### Akun demo sintetis

| Email | Peran |
|---|---|
| `konsumen@cireva.test` | Consumer |
| `brand.a@cireva.test` | Brand Demo A |
| `brand.b@cireva.test` | Brand Demo B |
| `partner.a@cireva.test` | Partner Demo A |
| `processor.a@cireva.test` | Processor Demo A |
| `reviewer@cireva.test` | Reviewer |
| `admin@cireva.test` | Admin |

Semua data demo. Tidak ada pembayaran, sertifikasi, atau kemitraan nyata.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan di `apps/web` |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | ESLint untuk `apps/web` |
| `npm run typecheck` | `next typegen` lalu `tsc --noEmit` |
| `npm run test:db` | Buat cluster PostgreSQL sementara, terapkan migrations, jalankan RLS tests |
| `npm run db:types` | Regenerasi `apps/web/lib/db/types.ts` dari migrations |
| `npm run smoke:auth` | Buat/hapus satu user sementara untuk memverifikasi Supabase Auth remote |
| `npm run verify:remote` | Verifikasi trigger profil, login, dan isolasi RLS per peran pada project remote |
| `npm run seed:auth` | Provision akun, membership, dan staff role demo |

## Environment

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — aman untuk client.
- `SUPABASE_SERVICE_ROLE_KEY` — hanya script server-side; jangan pernah dikirim ke client.
- `SUPABASE_DB_URL` — connection string Postgres untuk migration/type generation; server-only.
- `VISION_PROVIDER`, `VISION_API_KEY` — adapter vision server-side; kosong berarti jalur review manual.
- `APP_URL` — URL kanonik aplikasi (HTTPS untuk kamera).

## Keamanan dan otorisasi

- Registrasi publik hanya membuat consumer. Role brand/partner/processor/reviewer/admin diprovisi server-side melalui service role; tidak ada field role pada form registrasi.
- `memberships`, `staff_roles`, dan `organizations` tidak memiliki grant INSERT/UPDATE/DELETE untuk `authenticated`/`anon`. Self-grant ditolak oleh grant dan RLS.
- RLS default-deny: profil hanya milik sendiri, organisasi hanya untuk member, admin staff dapat melihat cakupan administrasi. Semua diuji di `tests/integration/rls.test.mjs`.
- Role/org mismatch ditolak trigger database, termasuk saat provisioning service role.
- Service-role key tidak diimpor ke aplikasi web; hanya dipakai script Node di `scripts/`.

## Batasan saat ini

- Migrations dan seed sudah diterapkan ke project Supabase remote; data demo bersifat sintetis dan dapat dihapus.
- Registrasi publik pada project remote dibatasi SMTP bawaan Supabase (kuota email per jam). `npm run verify:remote` memakai provisioning service role karena itu (ADR-008). Untuk menguji registrasi publik berulang, project demo perlu SMTP kustom atau konfirmasi email dimatikan.
- Halaman per peran masih placeholder; belum ada scan, klaim, QR, batch, ledger, atau dashboard.
- Belum ada deployment HTTPS; langkah ini memerlukan kredensial dan otorisasi tim.
- Halaman `/` adalah penanda fondasi, bukan landing page final, dan tidak menampilkan metrik.

## Langkah berikutnya

1. T05 — katalog, collection points, campaign, dan rate seed.
2. T06 — spike vision dengan sampel fisik.
3. T07+ — vertical slice konsumen → mitra → brand.

## Prinsip yang tidak boleh dilanggar

Scan bukan pengembalian, pengembalian bukan daur ulang. Tidak ada poin sebelum penerimaan fisik. Tidak ada hasil AI, metrik, atau transaksi palsu. Semua nilai finansial adalah simulasi.
