import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceRoleKey) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY are required.",
  );
  process.exit(1);
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const publicClient = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const email = `t04-smoke-${Date.now()}@cireva.test`;
const password = `Smoke-1-${randomBytes(12).toString("base64url")}`;
let userId;

try {
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "T04 Smoke Test" },
  });
  if (createError) throw createError;
  if (!created.user) throw new Error("Auth admin did not return a user.");
  userId = created.user.id;

  const { data: signedIn, error: signInError } = await publicClient.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw signInError;
  if (!signedIn.session) throw new Error("Sign-in returned no session.");

  const { data: current, error: currentError } = await publicClient.auth.getUser(
    signedIn.session.access_token,
  );
  if (currentError) throw currentError;
  if (current.user?.id !== userId) throw new Error("Authenticated user id mismatch.");

  console.log("Remote auth smoke test passed: create, sign-in, and getUser.");
} finally {
  if (userId) {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) {
      console.error(`Cleanup failed for temporary user: ${error.message}`);
      process.exitCode = 1;
    } else {
      console.log("Temporary smoke-test user deleted.");
    }
  }
}
