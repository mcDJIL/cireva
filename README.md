# Cireva

**Circular Economy, Reimagined.** Platform ekonomi sirkular untuk kemasan skincare lokal — submission TECHCOMFEST 2027, subtheme Economy & Digital Empowerment (SDG 8).

| Karya | Tautan |
|---|---|
| Web (hosted, HTTPS) | <https://cireva.site> |
| Source code | <https://github.com/mcDJIL/cireva> |
| Video demo | <https://drive.google.com/drive/folders/1ZmECdsQ1w0pbZ0SnUDqxsrag45bpJF3X?usp=sharing> |

## Tentang Cireva

Kemasan skincare bekas jarang kembali ke jalur yang benar. Catatan take-back tercecer di banyak tempat, brand tidak punya data untuk direkonsiliasi, dan mitra pengumpul bekerja dengan pencatatan manual. Cireva menyatukan alur itu: konsumen menyerahkan kemasan lewat QR, mitra memverifikasi fisiknya, dan setiap perpindahan nilai tercatat sebagai transaksi yang bisa ditelusuri.

Repo ini berisi aplikasi yang berjalan, bukan mockup. Angka dashboard berasal dari database, penerimaan fisik menulis ledger secara atomik, dan status pemulihan hanya berubah setelah batch selesai diolah. Scan hanyalah saran, poin baru terbit setelah kemasan diterima mitra, dan semua nilai finansial adalah simulasi demo.

## Cara kerjanya

1. **Scan.** Konsumen memilih titik setor lalu memotret kemasan atau upload foto. Server memvalidasi gambar (≤5 MB, decode ulang, strip metadata, simpan WebP di bucket privat).
2. **Identifikasi.** Vision adapter menyarankan kandidat SKU dari katalog tanpa menampilkan persentase keyakinan. Hasil ragu, unknown, atau timeout dibuang (`DISCARDED`), konsumen cukup scan ulang.
3. **Konfirmasi dan QR.** Setelah kandidat dikonfirmasi, server membekukan snapshot tarif dan membuat token QR acak 256-bit (disimpan sebagai hash, berlaku 30 menit). Masa klaim 24 jam. Menerbitkan ulang QR mencabut token lama tanpa memperpanjang masa klaim.
4. **Verifikasi fisik.** Mitra memeriksa QR, menimbang gram, dan mengisi checklist fisik. Penerimaan berjalan dalam satu transaksi PostgreSQL yang menulis verifikasi, token terpakai, status `COLLECTED`, lima entri ledger, komitmen budget, audit, dan idempotency receipt. Replay tidak pernah mengkredit dua kali. Budget kurang menolak seluruh transaksi.
5. **Batch dan recovery.** Mitra mengelompokkan item `COLLECTED` ke batch (satu brand + satu material). Organisasi PARTNER terpadu langsung mencatat batch sebagai `RECEIVED`, lalu mengolah dan mencatat outcome dengan bukti foto. Settlement melepas reserve pengolah dan mengkredit `floor(reserve × recovered / received)` per klaim.
6. **Pelaporan.** Brand melihat metrik cohort, sirkulasi, ledger ter-redaksi, dan ekspor CSV dari transaksi yang sama. Konsumen melihat poin final dan riwayat.

## Peran dan halaman

| Peran | Halaman utama | Fokus |
|---|---|---|
| Guest | `/`, `/cara-kerja`, `/fitur`, `/bisnis`, `/kalkulator`, `/kemitraan`, `/login`, `/register` | Informasi publik, kalkulator estimasi, pengajuan kemitraan |
| Consumer | `/app`, `/app/scan`, `/app/scan/[id]`, `/app/history`, `/app/rewards`, `/app/profile` | Scan, konfirmasi, QR, riwayat, reward |
| Partner | `/partner`, `/partner/verify`, `/partner/batches`, `/partner/processing`, `/partner/history`, `/partner/insentif`, `/partner/profile` | Verifikasi fisik, batch, recovery, insentif |
| Brand | `/brand`, `/brand/circulation`, `/brand/ledger` | Metrik, sirkulasi, tarif, top-up demo, ledger, CSV |
| Admin | `/admin`, `/admin/reviews`, `/admin/applications`, `/admin/claims`, `/admin/users`, `/admin/organizations`, `/admin/audit`, `/admin/profile` | Review AI, pengajuan kemitraan, monitoring, audit |

Hanya ada empat role: `CONSUMER`, `BRAND`, `PARTNER`, `ADMIN`. Satu organisasi `PARTNER` mengumpulkan sekaligus mengolah. Registrasi publik hanya membuat akun consumer. Brand dan partner mendaftar lewat `/kemitraan`, lalu ADMIN mereview dan menyetujui pengajuan sebelum organisasi dan membership diprovisikan. Self-grant ditolak di level database.

## Akun demo

Semua akun memakai password yang sama: `MYtc6MRVALvmbf7hqmU2Ad03` (diatur lewat `SEED_PASSWORD` saat seeding). Semua data yang dihasilkan adalah data demo.

| Email | Peran | Dashboard |
|---|---|---|
| `konsumen@cireva.test` | CONSUMER | `/app` |
| `brand.a@cireva.test` | BRAND — Brand Demo A | `/brand` |
| `brand.b@cireva.test` | BRAND — Brand Demo B | `/brand` |
| `partner.a@cireva.test` | PARTNER — Partner Demo A (titik Dago & Kemang) | `/partner` |
| `processor.a@cireva.test` | PARTNER — Mitra Pengolahan Demo A | `/partner` |
| `admin@cireva.test` | ADMIN | `/admin` |

## Arsitektur

- **Web:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4.
- **Backend:** Supabase Auth, PostgreSQL dengan RLS, private Storage, RPC transaksional.
- **Vision:** InferHub/Sumopod, DeepSeek, CLIP lokal, manual review.
- **Keamanan:** RLS, Origin check, `Idempotency-Key`, ledger/audit append-only, security headers.
- **Deploy:** Docker multi-stage, nginx, Let's Encrypt.

## Struktur repository

```text
cireva/
  apps/web/
    app/(public)/        # landing, cara-kerja, fitur, bisnis, kalkulator, kemitraan, auth
    app/(consumer)/      # /app: scan, history, rewards, profile
    app/(brand)/         # /brand: metrik, sirkulasi, ledger
    app/(operations)/    # /partner dan /admin
    app/api/v1/          # REST API: claims, reviews, partner, brand, admin, rewards, wallet, applications
    components/          # UI primitives, shell per peran, form, chart
    lib/                 # auth, claims, batches, brand, partner, admin, applications, rewards, wallet, vision
    proxy.ts             # refresh sesi, guard route, security headers
  deploy/                # docker-compose, konfigurasi nginx, bootstrap TLS
  scripts/               # seed, smoke test, E2E runner, check UI
  services/vision/       # service CLIP lokal opsional
  supabase/
    migrations/          # 001-015: schema, RLS, RPC (23 file)
    seed.sql             # organisasi, SKU, titik, kampanye, tarif, funding demo
    seed-circulation.sql # fixture sirkulasi brand
  tests/
    unit/                # logika murni
    integration/         # RLS/DB pada PostgreSQL sementara
    e2e/                 # Playwright: fungsional, API contract, responsive, security
```

## Menjalankan lokal

Prasyarat: Node.js >= 20.9 dan npm 10. Untuk migration remote, siapkan `SUPABASE_DB_URL` atau project yang sudah di-link ke Supabase CLI. `npm run test:db` membutuhkan binary PostgreSQL (`initdb`, `pg_ctl`, `createdb`, `psql`). Docker tidak diperlukan.

```bash
npm install
cp .env.example apps/web/.env.local   # URL + anon key Supabase, konfigurasi vision
cp .env.example .env                  # service-role key, SUPABASE_DB_URL, SEED_PASSWORD untuk script
npm run dev                           # http://localhost:3000
```

Next.js membaca `apps/web/.env.local`, script Node membaca `.env` di root. Jangan commit nilai rahasia. `.env*` diabaikan kecuali file contoh.

### Migration dan seed

Dengan project remote/dev yang ter-link:

```bash
npx supabase db push --remote --yes
psql "$SUPABASE_DB_URL" -f supabase/seed.sql
npm run seed:auth
npm run seed:demo-flow     # opsional: isi alur demo scan → accept → batch → recovery
```

Dengan Supabase lokal (butuh Docker):

```bash
npx supabase start
npx supabase db reset      # migration + seed.sql
npm run seed:auth          # arahkan .env ke URL/keys dari `supabase status`
```

Seed bersifat idempoten dan berlabel demo. `seed:auth` menolak berjalan tanpa `--demo`, memakai `SEED_PASSWORD` bila diisi, dan tidak mencetak service-role key. `seed:ready` menyiapkan klaim `COLLECTED` tanpa batch. `seed:rewards` mengisi saldo poin demo konsumen.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` / `build` / `start` | Jalankan pengembangan, build produksi, jalankan hasil build |
| `npm run lint` / `typecheck` | ESLint dan `next typegen && tsc --noEmit` |
| `npm run check:ui` | Cek shell/UI via Chromium headless (overflow, landmark, drawer, guard) |
| `npm run test:unit` | Unit test logika murni |
| `npm run test:db` | Cluster PostgreSQL sementara + seluruh migration, lalu DB/RLS test |
| `npm run e2e` / `e2e:public` / `e2e:report` | Playwright penuh, hanya halaman publik, atau buka laporan HTML |
| `npm run verify:remote` / `smoke:auth` | Verifikasi auth/RLS dan smoke test pada project remote |
| `npm run vision:serve` / `vision:bench` / `smoke:vision` | Service CLIP lokal, benchmark, dan satu panggilan nyata ke provider aktif |
| `npm run db:types` | Regenerasi tipe Supabase (`apps/web/lib/db/types.ts`) |
| `npm run seed:auth` / `seed:demo-flow` / `seed:ready` / `seed:rewards` | Provision akun demo dan isi skenario demo |

## Pengujian

Hasil yang tercatat saat pengembangan:

- Unit test: **53/53** lulus.
- DB/integrasi: **97/97** lulus pada PostgreSQL sementara (RLS, ledger, idempotency, budget, settlement, applications, rewards).
- Remote auth/RLS hosted: **10/10** lulus.
- E2E Playwright (chromium + mobile Pixel 5, production build + hosted Supabase): fungsional **102/102**, responsive **38/38**, API contract **28/28**, security boundary **5/5**.
- `build`, `typecheck`, dan `lint` lulus tanpa error.

Kamera QR (`getUserMedia`/`BarcodeDetector`) dan panggilan vision live tidak diotomasi di E2E. Keduanya diuji manual dan lewat fallback.

## Deploy

Target: satu VPS dengan Docker Engine + Compose plugin, port 80/443 terbuka, dan domain yang sudah mengarah ke IP VPS. Supabase tetap hosted, container hanya menjalankan aplikasi web (`apps/web`). Service vision lokal tidak dideploy, gunakan provider remote lewat env `VISION_*`.

```bash
git clone <repo> cireva && cd cireva
cp .env.production.example .env.production
# isi nilai asli dan set APP_URL=https://cireva.site
docker compose -f deploy/docker-compose.yml --env-file .env.production up -d --build app
curl -I http://127.0.0.1:8891
```

`NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` di-inline saat build, variabel lain dibaca runtime. `CIREVA_PORT` (default `8891`) dan `CIREVA_BIND` (default `0.0.0.0`) mengatur port host. Pakai `127.0.0.1` bila nginx berjalan di host.

### HTTPS

**Opsi A — nginx + certbot di host.** Pasang `nginx` dan `certbot`, lalu terbitkan sertifikat:

```bash
sudo certbot certonly --nginx -d cireva.site -d www.cireva.site
```

Proxy ke `127.0.0.1:8891` di port 443, teruskan `Host` dan `X-Forwarded-*`, dan set `client_max_body_size 12m`. Set `CIREVA_BIND=127.0.0.1` di `.env.production` agar port 8891 tidak terekspos langsung.

**Opsi B — nginx + certbot di compose.** DNS harus sudah mengarah ke VPS:

```bash
sh deploy/init-letsencrypt.sh you@example.com
docker compose -f deploy/docker-compose.yml --env-file .env.production --profile proxy up -d
```

Skrip bootstrap menyiapkan sertifikat sementara, meminta sertifikat Let's Encrypt via HTTP-01, lalu reload nginx. Konfigurasi ada di `deploy/nginx/cireva.conf`, sertifikat runtime di `deploy/nginx/certs/` (diabaikan Git).

### Update dan migration

```bash
git pull
docker compose -f deploy/docker-compose.yml --env-file .env.production up -d --build app
```

Migration dijalankan dari mesin dev, bukan dari container: `npx supabase db push --remote --yes`. Kamera membutuhkan HTTPS. Upload dibatasi 5 MB di aplikasi dan 12 MB di nginx. `.env.production` tidak pernah di-commit.

---

Scan bukan pengembalian, pengembalian bukan daur ulang. Tidak ada poin sebelum penerimaan fisik, tidak ada hasil AI atau metrik palsu, dan semua angka uang adalah simulasi.
