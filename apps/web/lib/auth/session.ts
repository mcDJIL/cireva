import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AppRole =
  | "CONSUMER"
  | "BRAND"
  | "PARTNER"
  | "PROCESSOR"
  | "REVIEWER"
  | "ADMIN";

type MembershipRole = "BRAND" | "PARTNER" | "PROCESSOR";
type StaffRole = "REVIEWER" | "ADMIN";

export type ViewerMembership = {
  orgId: string;
  orgName: string;
  role: MembershipRole;
};

export type Viewer = {
  userId: string;
  email: string | null;
  displayName: string;
  city: string | null;
  memberships: ViewerMembership[];
  staffRoles: StaffRole[];
  roles: AppRole[];
  home: string;
};

function resolveHome(roles: AppRole[]): string {
  if (roles.includes("ADMIN") || roles.includes("REVIEWER")) return "/admin";
  if (roles.includes("BRAND")) return "/brand";
  if (roles.includes("PARTNER")) return "/partner";
  if (roles.includes("PROCESSOR")) return "/processor";
  return "/app";
}

/**
 * Resolves the authenticated viewer and their server-verified roles.
 * Roles come from memberships/staff_roles under RLS, never from user metadata.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    return null;
  }

  let user: User | null = null;
  try {
    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();
    user = currentUser;
  } catch {
    return null;
  }

  if (!user) return null;

  // RLS lets admins read every row, so the viewer query must filter by user_id
  // explicitly; otherwise another user's roles would be attributed to them.
  const [profileResult, membershipResult, staffResult] = await Promise.all([
    supabase.from("profiles").select("display_name, city").eq("id", user.id).maybeSingle(),
    supabase
      .from("memberships")
      .select("org_id, role")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase.from("staff_roles").select("role").eq("user_id", user.id),
  ]);

  if (profileResult.error || membershipResult.error || staffResult.error) {
    throw new Error("AUTH_PROFILE_UNAVAILABLE");
  }

  const membershipRows = membershipResult.data ?? [];
  const staffRows = staffResult.data ?? [];
  const orgIds = [...new Set(membershipRows.map((row) => row.org_id))];

  let orgRows: Array<{ id: string; name: string }> = [];
  if (orgIds.length > 0) {
    const orgResult = await supabase.from("organizations").select("id, name").in("id", orgIds);
    if (orgResult.error) {
      throw new Error("AUTH_PROFILE_UNAVAILABLE");
    }
    orgRows = orgResult.data ?? [];
  }

  const orgNames = new Map(orgRows.map((org) => [org.id, org.name]));
  const memberships: ViewerMembership[] = membershipRows.map((row) => ({
    orgId: row.org_id,
    orgName: orgNames.get(row.org_id) ?? "Organisasi",
    role: row.role,
  }));
  const staffRoles: StaffRole[] = staffRows.map((row) => row.role);

  const roles: AppRole[] = [];
  if (staffRoles.includes("ADMIN")) roles.push("ADMIN");
  if (staffRoles.includes("REVIEWER")) roles.push("REVIEWER");
  for (const role of new Set(memberships.map((membership) => membership.role))) {
    roles.push(role);
  }
  if (roles.length === 0) roles.push("CONSUMER");

  return {
    userId: user.id,
    email: user.email ?? null,
    displayName:
      profileResult.data?.display_name ?? user.email?.split("@")[0] ?? "Pengguna Cireva",
    city: profileResult.data?.city ?? null,
    memberships,
    staffRoles,
    roles,
    home: resolveHome(roles),
  };
});

export async function requireViewer(): Promise<Viewer> {
  let viewer: Viewer | null = null;
  try {
    viewer = await getViewer();
  } catch {
    redirect("/auth/error");
  }

  if (!viewer) {
    redirect("/login");
  }

  return viewer;
}

export async function requireRole(allowed: AppRole[]): Promise<Viewer | null> {
  const viewer = await requireViewer();
  return allowed.some((role) => viewer.roles.includes(role)) ? viewer : null;
}
