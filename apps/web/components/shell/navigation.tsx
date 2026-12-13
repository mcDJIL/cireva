"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { isRouteActive, type NavItem } from "@/lib/ui/navigation";

const ICONS = { "consumer-home": ["/icons/home-consumer.svg", 16, 18], "consumer-scan": ["/icons/scan.svg", 16, 16], "consumer-history": ["/icons/history.svg", 16, 16], "consumer-profile": ["/icons/profile.svg", 16, 16], "brand-circulation": ["/icons/circulation.svg", 16, 16], "brand-ledger": ["/icons/ledger.svg", 16, 16], "dashboard-home": ["/icons/home-dashboard.svg", 15, 15], "partner-verify": ["/icons/verify.svg", 16, 16], "partner-batch": ["/icons/batch.svg", 16, 16], "partner-processing": ["/icons/recovery.svg", 16, 16], "partner-history": ["/icons/partner-history.svg", 16, 16], "partner-insentif": ["/icons/partner-insentif.svg", 16, 16], "partner-profile": ["/icons/partner-profile.svg", 16, 16], "admin-review": ["/icons/admin-review.svg", 16, 16], "admin-applications": ["/icons/admin-applications.svg", 16, 16], "admin-claims": ["/icons/admin-claims.svg", 16, 16], "admin-users": ["/icons/profile.svg", 16, 16], "admin-orgs": ["/icons/batch.svg", 16, 16], "admin-audit": ["/icons/partner-history.svg", 16, 16], "admin-profile": ["/icons/partner-profile.svg", 16, 16] } as const;

export function Navigation({ items, label, className = "", exact = false }: { items: NavItem[]; label: string; className?: string; exact?: boolean }) {
  const pathname = usePathname();
  return <nav aria-label={label} className={`navigation ${className}`}>
    {items.map((item) => <Link href={item.href} key={item.href} aria-current={isRouteActive(pathname, item.href, item.exact ?? exact) ? "page" : undefined}>
      {item.icon ? <span className="nav-icon" aria-hidden="true"><Image src={ICONS[item.icon][0]} width={ICONS[item.icon][1]} height={ICONS[item.icon][2]} alt="" /></span> : null}
      <span>{item.label}</span>
    </Link>)}
  </nav>;
}
