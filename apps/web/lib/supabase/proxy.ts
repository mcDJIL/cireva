import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/db/types";
import { tryGetSupabasePublicEnv } from "./env";

/**
 * Refreshes the Supabase session and returns the current user. If Supabase is
 * not configured yet, public pages still render and auth pages explain the
 * missing configuration instead of crashing.
 */
export async function refreshSupabaseSession(request: NextRequest) {
  const env = tryGetSupabasePublicEnv();
  if (!env) {
    return { response: NextResponse.next({ request }), user: null };
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  let user: User | null = null;
  try {
    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();
    user = currentUser;
  } catch {
    // An unavailable auth service is treated as unauthenticated. Protected
    // pages redirect to login instead of failing the whole request.
  }

  return { response, user };
}
