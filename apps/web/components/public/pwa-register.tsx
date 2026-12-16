"use client";
import { useEffect } from "react";

/** Registers the offline service worker once, in production only. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => { void navigator.serviceWorker.register("/sw.js").catch(() => { /* Offline support stays best-effort. */ }); };
    if (document.readyState === "complete") { register(); return; }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
