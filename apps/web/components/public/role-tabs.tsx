"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/public/icon";

const NOTES = {
  consumer: "Akun konsumen mendaftar sendiri melalui formulir ini.",
  business:
    "Mitra dan brand masuk lewat formulir yang sama. Akun diprovisi admin setelah pengajuan kemitraan ditinjau — tidak ada pendaftaran mandiri.",
} as const;

export function RoleTabs({ mode }: { mode: "login" | "register" }) {
  const [role, setRole] = useState<"consumer" | "business">("consumer");
  return (
    <div className="grid gap-2">
      <div
        className="grid grid-cols-2 gap-1 rounded-2xl border border-emerald-950/5 bg-[#f4f7f6] p-1"
        role="tablist"
        aria-label="Jenis akun"
      >
        <button
          type="button"
          role="tab"
          aria-selected={role === "consumer"}
          onClick={() => setRole("consumer")}
          className={`flex min-h-11 flex-col items-center justify-center rounded-xl px-2 py-1.5 font-heading text-xs font-bold transition-all duration-300 sm:text-sm ${
            role === "consumer"
              ? "bg-brand text-white shadow-[0_6px_16px_rgba(0,105,72,0.25)]"
              : "text-slate-600 hover:bg-white"
          }`}
        >
          <span>Pengguna Pribadi</span>
          <span className={`text-[10px] font-medium ${role === "consumer" ? "text-emerald-100" : "text-slate-400"}`}>
            B2C · konsumen
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={role === "business"}
          onClick={() => setRole("business")}
          className={`flex min-h-11 flex-col items-center justify-center rounded-xl px-2 py-1.5 font-heading text-xs font-bold transition-all duration-300 sm:text-sm ${
            role === "business"
              ? "bg-brand text-white shadow-[0_6px_16px_rgba(0,105,72,0.25)]"
              : "text-slate-600 hover:bg-white"
          }`}
        >
          <span>Mitra Bisnis</span>
          <span className={`text-[10px] font-medium ${role === "business" ? "text-emerald-100" : "text-slate-400"}`}>
            B2B · solusi EPR
          </span>
        </button>
      </div>
      <p role="note" className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
        <Icon name="shield" size={13} className="mt-0.5 flex-none text-brand" />
        <span>
          {NOTES[role]}
          {mode === "register" && role === "business" ? (
            <>
              {" "}
              <Link href="/kemitraan" className="font-semibold text-brand underline underline-offset-2">
                Ajukan kemitraan →
              </Link>
            </>
          ) : null}
        </span>
      </p>
    </div>
  );
}
