"use client";
import { usePathname } from "next/navigation";

const TITLES: Array<[RegExp, string]> = [
  [/^\/partner\/verify/, "Verifikasi QR"],
  [/^\/partner\/batches/, "Batch Kemasan"],
  [/^\/partner\/processing/, "Pengolahan & Recovery"],
  [/^\/partner\/history/, "Riwayat Mitra"],
  [/^\/partner\/insentif/, "Alokasi Insentif"],
  [/^\/partner\/profile/, "Profil Mitra"],
  [/^\/partner\/?$/, "Beranda Mitra"],
];

export function PartnerTopbarTitle() {
  const pathname = usePathname();
  const title = TITLES.find(([pattern]) => pattern.test(pathname))?.[1] ?? "Ruang Mitra";
  return <p className="truncate font-heading text-sm font-bold tracking-[-0.02em] text-[#131b2e] sm:text-base">{title}</p>;
}
