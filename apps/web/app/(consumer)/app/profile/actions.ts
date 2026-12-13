"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Database constraints mirror these bounds (profiles_display_name_len/city_len).
const profileSchema = z.object({
  display_name: z.string().trim().min(1).max(80),
  city: z.string().trim().max(80),
});

export async function updateProfileAction(formData: FormData) {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) redirect("/");

  const parsed = profileSchema.safeParse({
    display_name: typeof formData.get("display_name") === "string" ? formData.get("display_name") : "",
    city: typeof formData.get("city") === "string" ? formData.get("city") : "",
  });
  if (!parsed.success) redirect("/app/profile?error=validation");

  // RLS profiles_update_own scopes the write to the session owner; only the
  // two editable safe fields are sent. The trigger maintains updated_at.
  const db = await createSupabaseServerClient();
  const { error } = await db.from("profiles").update({
    display_name: parsed.data.display_name,
    city: parsed.data.city || null,
  }).eq("id", viewer.userId);

  if (error) redirect("/app/profile?error=failed");
  revalidatePath("/app/profile");
  redirect("/app/profile?saved=1");
}
