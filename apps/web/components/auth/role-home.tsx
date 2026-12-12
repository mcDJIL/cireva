import type { ReactNode } from "react";
import { LogoutButton } from "./logout-button";

type RoleHomeProps = {
  viewerName: string;
  viewerEmail: string | null;
  eyebrow: string;
  title: string;
  description: string;
  children?: ReactNode;
};

export function RoleHome({
  viewerName,
  viewerEmail,
  eyebrow,
  title,
  description,
  children,
}: RoleHomeProps) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-zinc-500">{eyebrow}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
            Halo, {viewerName}
          </h1>
          {viewerEmail ? <p className="mt-1 text-sm text-zinc-600">{viewerEmail}</p> : null}
        </div>
        <LogoutButton />
      </header>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-zinc-900">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">{description}</p>
        {children ? <div className="mt-4">{children}</div> : null}
      </section>

      <p className="text-xs text-zinc-500">
        Tahap fondasi. Tidak ada data transaksi atau metrik yang ditampilkan.
      </p>
    </main>
  );
}
