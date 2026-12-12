import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
 return <Link href={href} className="wordmark" aria-label="Cireva — beranda">Cireva<span className="wordmark-dot" aria-hidden="true">.</span></Link>;
}
