"use client";
import { useState } from "react";

const NOTES = {
  consumer: "Akun konsumen mendaftar sendiri melalui formulir ini.",
  business: "Mitra, pengolah, brand, dan reviewer masuk lewat formulir yang sama. Akun diprovisi admin, tidak ada pendaftaran mandiri.",
} as const;

export function RoleTabs({ mode }: { mode: "login" | "register" }) {
  const [role, setRole] = useState<"consumer" | "business">("consumer");
  return <div className="grid gap-2">
    <div className="grid grid-cols-2 gap-1 rounded-full bg-[var(--color-surface-subtle)] p-1" role="tablist" aria-label="Jenis akun">
      <button type="button" role="tab" aria-selected={role === "consumer"} onClick={() => setRole("consumer")}
        className={`ui-button min-h-9 ${role === "consumer" ? "ui-button-primary" : "ui-button-ghost"}`}>Pengguna (B2C)</button>
      <button type="button" role="tab" aria-selected={role === "business"} onClick={() => setRole("business")}
        className={`ui-button min-h-9 ${role === "business" ? "ui-button-primary" : "ui-button-ghost"}`}>Mitra Bisnis</button>
    </div>
    <p role="note" className="ui-field-hint">{NOTES[role]}</p>
    {mode === "register" && role === "business" ? <p className="ui-field-hint text-[var(--color-warning)]">Registrasi publik hanya untuk konsumen; akun bisnis tetap diprovisi admin.</p> : null}
  </div>;
}
