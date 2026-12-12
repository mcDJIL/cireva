# Cireva

**Circular Economy, Reimagined.** Platform ekonomi sirkular terverifikasi untuk kemasan skincare lokal — TECHCOMFEST 2027, subtheme Economy & Digital Empowerment (SDG 8).

> Status: fondasi engineering (T02). Belum ada autentikasi, database, API, alur klaim, atau data demo. Aplikasi belum dideploy.

## Stack

- Next.js 16 (App Router, Turbopack) + React 19 + TypeScript strict
- Tailwind CSS 4
- Supabase Auth/Postgres/Storage (ditambahkan pada T04)
- npm workspaces sebagai monorepo

## Struktur repository

```text
cireva/
  apps/web/              # aplikasi Next.js
    app/                 # route, layout, halaman
    public/              # aset publik
  supabase/              # migrations + seed (menyusul T04)
  tests/                 # integration/E2E (menyusul)
  .env.example           # nama variabel saja, tanpa nilai rahasia
  package.json           # workspace root dan script delegasi
```

Folder `services/vision/` hanya dibuat jika layanan Python terpisah benar-benar dipakai.

## Menjalankan lokal

Prasyarat: Node.js >= 20.9 dan npm 10.

```bash
npm install
cp .env.example apps/web/.env.local   # isi nilai Supabase/vision saat tersedia
npm run dev                           # http://localhost:3000
```

Next.js memuat `.env.local` dari direktori aplikasi (`apps/web`), sehingga contoh di root harus disalin ke sana. Jangan commit nilai rahasia; `.env*` diabaikan kecuali `.env.example`.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server pengembangan di `apps/web` |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build |
| `npm run lint` | ESLint untuk `apps/web` |
| `npm run typecheck` | `next typegen` lalu `tsc --noEmit` |

Semua perintah dijalankan dari root repository dan didelegasikan ke workspace `@cireva/web`.

## Variabel environment

Nama variabel didefinisikan di `.env.example`:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — aman untuk client.
- `SUPABASE_SERVICE_ROLE_KEY` — hanya server; jangan pernah dikirim ke client.
- `VISION_PROVIDER`, `VISION_API_KEY` — adapter vision server-side; kosong berarti jalur review manual.
- `APP_URL` — URL kanonik aplikasi (HTTPS untuk kamera).

## Batasan saat ini

- Belum ada halaman publik final, autentikasi, database, API, atau alur klaim.
- Belum ada akun demo, migration, seed, atau data sintetis.
- Belum ada deployment HTTPS; langkah ini memerlukan kredensial dan otorisasi tim.
- Halaman `/` hanya penanda fondasi, bukan landing page dan tidak menampilkan metrik apa pun.

## Prinsip yang tidak boleh dilanggar

Scan bukan pengembalian, pengembalian bukan daur ulang. Tidak ada poin sebelum penerimaan fisik. Tidak ada hasil AI, metrik, atau transaksi palsu. Semua nilai finansial adalah simulasi.
