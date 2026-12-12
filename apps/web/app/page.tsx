export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <p className="text-sm font-semibold tracking-wide text-zinc-600">Cireva</p>
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
        Circular Economy, Reimagined.
      </h1>
      <p className="max-w-prose text-base leading-relaxed text-zinc-600">
        Fondasi aplikasi sedang disiapkan. Halaman publik, alur konsumen, portal
        mitra, dan dashboard brand akan dibangun bertahap sesuai{" "}
        <code className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-sm">
          roadmap pengembangan
        </code>
        .
      </p>
      <p className="text-sm text-zinc-500">
        Belum ada data, transaksi, atau hasil AI pada tahap ini.
      </p>
    </main>
  );
}
