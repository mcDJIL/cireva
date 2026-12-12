"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Native modal supplies focus containment, Escape and inert background behavior. */
export function MobileNavigation({ title, children }: { title: string; children: ReactNode }) {
 const dialog = useRef<HTMLDialogElement>(null), trigger = useRef<HTMLButtonElement>(null);
 const [open, setOpen] = useState(false);
 const id = useId();
 const close = () => dialog.current?.close();
 useEffect(() => {
  const media = matchMedia("(min-width: 1024px)");
  const resize = () => { if (media.matches) dialog.current?.close(); };
  media.addEventListener("change", resize);
  return () => media.removeEventListener("change", resize);
 }, []);
 useEffect(() => {
  if (!open) return;
  const previous = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  return () => { document.body.style.overflow = previous; };
 }, [open]);
 return <>
  <button ref={trigger} type="button" className="ui-button ui-button-ghost ui-icon-button mobile-nav-trigger" aria-label="Buka navigasi" aria-expanded={open} aria-controls={id} aria-haspopup="dialog"
   onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
   <span className="menu-lines" aria-hidden="true"><span /><span /><span /></span>
  </button>
  <dialog ref={dialog} id={id} aria-labelledby={`${id}-title`} aria-modal="true" className="mobile-drawer on-dark"
   onClose={() => { setOpen(false); if (trigger.current?.getClientRects().length) trigger.current.focus(); }}
   onKeyDown={(event) => {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')).filter((node) => node.getClientRects().length);
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
   }}
   onClick={(event) => {
    if (event.target instanceof Element && event.target.closest("a[href]")) close();
    if (event.target === event.currentTarget) {
     const rect = event.currentTarget.getBoundingClientRect();
     if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    }
   }}>
   <div className="mobile-drawer-heading"><h2 id={`${id}-title`}>{title}</h2><Button variant="ghost" onClick={close} autoFocus>Tutup</Button></div>
   <div className="mobile-drawer-body">{children}</div>
  </dialog>
 </>;
}
