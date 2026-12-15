"use client";
import { usePathname } from "next/navigation";

const TITLES: Array<[RegExp, string]> = [
  [/^\/app\/scan\/[^/]+/, "Detail Klaim"],
  [/^\/app\/scan/, "Pindai Kemasan"],
  [/^\/app\/rewards/, "Rewards & Poin"],
  [/^\/app\/history/, "Riwayat Aktivitas"],
  [/^\/app\/profile/, "Profil Konsumen"],
  [/^\/app\/?$/, "Beranda Konsumen"],
];

export function ConsumerTopbarTitle() {
  const pathname = usePathname();
  const title = TITLES.find(([pattern]) => pattern.test(pathname))?.[1] ?? "Ruang Konsumen";
  return <p className="truncate font-heading text-sm font-bold tracking-[-0.02em] text-[#131b2e] sm:text-base">{title}</p>;
}
