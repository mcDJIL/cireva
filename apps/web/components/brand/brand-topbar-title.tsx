"use client";
import { usePathname } from "next/navigation";

const TITLES: Array<[RegExp, string]> = [
  [/^\/brand\/circulation/, "Sirkulasi Kemasan"],
  [/^\/brand\/ledger/, "Alokasi & Dividen"],
  [/^\/brand\/?$/, "Beranda Brand"],
];

export function BrandTopbarTitle() {
  const pathname = usePathname();
  const title = TITLES.find(([pattern]) => pattern.test(pathname))?.[1] ?? "Portal Brand";
  return <p className="truncate font-heading text-sm font-bold tracking-[-0.02em] text-[#131b2e] sm:text-base">{title}</p>;
}
