"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { tryGetSupabasePublicEnv } from "@/lib/supabase/env";

const emailSchema = z.email().max(254);
const passwordSchema = z.string().min(8).max(200);

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

const registerSchema = z.object({
  display_name: z.string().trim().min(1).max(80),
  city: z.string().trim().max(80).optional(),
  email: emailSchema,
  password: passwordSchema,
});

function getString(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

function safeNext(value: string | undefined): string | null {
  if (!value || value.includes("\\") || /%5c/i.test(value) || /[\u0000-\u001f]/.test(value)) {
    return null;
  }

  const base = "http://cireva.invalid";

  try {
    const target = new URL(value, base);
    if (target.origin !== base) {
      return null;
    }
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return null;
  }
}

function mapAuthError(error: { code?: string; status?: number }): string {
  if (error.status === 429) return "rate_limited";
  if (error.code === "email_address_invalid") return "invalid_email";
  if (error.code === "email_not_confirmed") return "check_email";
  if (error.code === "user_already_exists" || error.code === "email_exists") {
    return "email_exists";
  }
  if (error.code === "weak_password") return "weak_password";
  if (error.code === "invalid_credentials") return "invalid_credentials";
  return "auth_failed";
}

export async function loginAction(formData: FormData) {
  const parsed = loginSchema.safeParse({
    email: getString(formData, "email"),
    password: getString(formData, "password"),
    next: getString(formData, "next"),
  });

  if (!parsed.success) {
    redirect("/login?error=validation");
  }

  if (!tryGetSupabasePublicEnv()) {
    redirect("/login?error=config");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    redirect(`/login?error=${mapAuthError(error)}`);
  }

  redirect(safeNext(parsed.data.next) ?? "/auth/continue");
}

export async function registerAction(formData: FormData) {
  const parsed = registerSchema.safeParse({
    display_name: getString(formData, "display_name"),
    city: getString(formData, "city"),
    email: getString(formData, "email"),
    password: getString(formData, "password"),
  });

  if (!parsed.success) {
    redirect("/register?error=validation");
  }

  if (!tryGetSupabasePublicEnv()) {
    redirect("/register?error=config");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        display_name: parsed.data.display_name,
        city: parsed.data.city || null,
      },
    },
  });

  if (error) {
    redirect(`/register?error=${mapAuthError(error)}`);
  }

  if (data.session) {
    redirect("/auth/continue");
  }

  redirect("/login?notice=check_email");
}

export async function logoutAction() {
  try {
    if (tryGetSupabasePublicEnv()) {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    }
  } catch {
    // A failed sign-out must not trap the user; the redirect clears the view.
  }

  redirect("/");
}
