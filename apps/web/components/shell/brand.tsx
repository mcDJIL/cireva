import Link from "next/link";
import { LeafMark } from "@/components/public/art";

export function Brand({ href = "/" }: { href?: string }) {
  return <Link href={href} className="wordmark" aria-label="Cireva — beranda"><LeafMark size={30} />Cireva<span className="wordmark-dot" aria-hidden="true">.</span></Link>;
}
