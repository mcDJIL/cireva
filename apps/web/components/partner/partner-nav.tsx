"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isRouteActive, type NavItem } from "@/lib/ui/navigation";
import { Icon } from "@/components/public/icon";

const ICONS: Record<string, Parameters<typeof Icon>[0]["name"]> = {
  "/partner": "chart",
  "/partner/verify": "qr",
  "/partner/batches": "box",
  "/partner/processing": "recycle",
  "/partner/history": "doc",
  "/partner/insentif": "coins",
  "/partner/profile": "user",
};

export function PartnerNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex flex-col gap-1.5">
      {items.map((item) => {
        const active = isRouteActive(pathname, item.href, item.exact);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`group flex min-h-11 items-center gap-3 rounded-full px-4 py-2.5 text-sm font-semibold transition-all duration-300 ${
              active
                ? "bg-[#10b981] text-white shadow-[0_12px_28px_-10px_rgba(16,185,129,0.85)]"
                : "text-[#a7cdbd] hover:translate-x-1 hover:bg-white/10 hover:text-white"
            }`}
          >
            <span className={`grid size-7 flex-none place-items-center rounded-full transition-colors duration-300 ${active ? "bg-white/20 text-white" : "bg-white/5 text-[#85f8c4] group-hover:bg-white/15"}`} aria-hidden="true">
              <Icon name={ICONS[item.href] ?? "leaf"} size={15} />
            </span>
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
