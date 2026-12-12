"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { isRouteActive, type NavItem } from "@/lib/ui/navigation";

export function Navigation({ items, label, className = "", exact = false }: { items: NavItem[]; label: string; className?: string; exact?: boolean }) {
 const pathname = usePathname();
 return <nav aria-label={label} className={`navigation ${className}`}>
  {items.map((item) => <Link href={item.href} key={item.href} aria-current={isRouteActive(pathname, item.href, item.exact ?? exact) ? "page" : undefined}>
   {item.icon ? <span className="nav-icon" aria-hidden="true"><Image src={item.icon === "consumer-home" ? "/icons/home-consumer.svg" : "/icons/home-dashboard.svg"} width={item.icon === "consumer-home" ? 16 : 15} height={item.icon === "consumer-home" ? 18 : 15} alt="" /></span> : null}
   <span>{item.label}</span>
  </Link>)}
 </nav>;
}
