import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <p className="text-sm font-semibold tracking-wide text-zinc-600">Cireva</p>
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
        Circular Economy, Reimagined.
      </h1>
      <p className="max-w-prose text-base leading-relaxed text-zinc-600">
        Fondasi autentikasi dan peran sudah aktif. Halaman publik, alur konsumen,
        portal mitra, dan dashboard brand akan dibangun bertahap sesuai{" "}
        <code className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-sm">
          roadmap pengembangan
        </code>
        .
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/login"
          className="rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
        >
          Masuk
        </Link>
        <Link
          href="/register"
          className="rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
        >
          Daftar sebagai konsumen
        </Link>
      </div>
      <p className="text-sm text-zinc-500">
        Belum ada data, transaksi, atau hasil AI pada tahap ini.
      </p>
    </main>
  );
}
