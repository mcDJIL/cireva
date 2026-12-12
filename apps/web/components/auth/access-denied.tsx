import Link from "next/link";
import { LogoutButton } from "./logout-button";

export function AccessDenied() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-6 py-16">
      <p className="text-sm font-semibold tracking-wide text-zinc-600">Cireva</p>
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Akses ditolak</h1>
      <p className="text-sm leading-relaxed text-zinc-600">
        Akun Anda tidak memiliki peran yang diperlukan untuk halaman ini.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/auth/continue"
          className="rounded-lg bg-emerald-800 px-3 py-2 text-sm font-medium text-white transition hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/30"
        >
          Kembali ke halaman saya
        </Link>
        <LogoutButton />
      </div>
    </main>
  );
}
