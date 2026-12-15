import Link from "next/link";
import { LeafMark } from "@/components/public/art";

export function Brand({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`wordmark group ${className}`.trim()} aria-label="Cireva — beranda">
      <LeafMark size={30} />
      <span className="transition-colors duration-300 group-hover:text-[#85f8c4]">Cireva</span>
      <span className="wordmark-dot" aria-hidden="true">.</span>
    </Link>
  );
}
