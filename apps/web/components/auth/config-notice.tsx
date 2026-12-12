export function ConfigNotice() {
  return (
    <p
      role="status"
      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-900"
    >
      Supabase belum dikonfigurasi. Isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
      <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> di <code>apps/web/.env.local</code>.
    </p>
  );
}
