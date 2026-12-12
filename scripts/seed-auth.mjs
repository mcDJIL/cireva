import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const DEMO_FLAG = "--demo";

if (!process.argv.includes(DEMO_FLAG)) {
  console.error(
    "Refusing to seed. Run with --demo against a synthetic development project only.",
  );
  process.exit(1);
}

if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "1") {
  console.error(
    "Refusing to seed with NODE_ENV=production. Set SEED_ALLOW_PRODUCTION=1 only for an approved demo project.",
  );
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required. Put them in .env (ignored by git).",
  );
  process.exit(1);
}

const password = process.env.SEED_PASSWORD ?? randomBytes(18).toString("base64url");
if (password.length < 8) {
  console.error("SEED_PASSWORD must be at least 8 characters.");
  process.exit(1);
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const organizations = [
  {
    id: "00000000-0000-4000-8000-0000000000a1",
    type: "BRAND",
    name: "Brand Demo A",
    active: true,
    is_demo: true,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a2",
    type: "BRAND",
    name: "Brand Demo B",
    active: true,
    is_demo: true,
  },
  {
    id: "00000000-0000-4000-8000-0000000000b1",
    type: "PARTNER",
    name: "Partner Demo A",
    active: true,
    is_demo: true,
  },
  {
    id: "00000000-0000-4000-8000-0000000000c1",
    type: "PROCESSOR",
    name: "Processor Demo A",
    active: true,
    is_demo: true,
  },
];

const POINTS = {
  dago: "30000000-0000-4000-8000-0000000000d1",
  kemang: "30000000-0000-4000-8000-0000000000d2",
};

const users = [
  {
    email: "konsumen@cireva.test",
    displayName: "Konsumen Demo",
    city: "Bandung",
  },
  {
    email: "brand.a@cireva.test",
    displayName: "Brand A Demo",
    city: "Jakarta",
    membership: { orgId: organizations[0].id, role: "BRAND" },
  },
  {
    email: "brand.b@cireva.test",
    displayName: "Brand B Demo",
    city: "Surabaya",
    membership: { orgId: organizations[1].id, role: "BRAND" },
  },
  {
    email: "partner.a@cireva.test",
    displayName: "Partner A Demo",
    city: "Bandung",
    membership: { orgId: organizations[2].id, role: "PARTNER" },
    pointIds: [POINTS.dago, POINTS.kemang],
  },
  {
    email: "processor.a@cireva.test",
    displayName: "Processor A Demo",
    city: "Bekasi",
    membership: { orgId: organizations[3].id, role: "PROCESSOR" },
  },
  {
    email: "reviewer@cireva.test",
    displayName: "Reviewer Demo",
    staffRole: "REVIEWER",
  },
  {
    email: "admin@cireva.test",
    displayName: "Admin Demo",
    staffRole: "ADMIN",
  },
];

async function findUserByEmail(email) {
  const normalized = email.toLowerCase();

  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) {
      throw new Error(`Gagal membaca daftar pengguna: ${error.message}`);
    }

    const found = data.users.find((user) => user.email?.toLowerCase() === normalized);
    if (found) return found;
    if (data.users.length < 200) return null;
  }

  throw new Error("Terlalu banyak pengguna untuk dicari; periksa manual di dashboard.");
}

async function ensureUser(spec) {
  const existing = await findUserByEmail(spec.email);
  if (existing) {
    return { user: existing, created: false };
  }

  const { data, error } = await admin.auth.admin.createUser({
    email: spec.email,
    password,
    email_confirm: true,
    user_metadata: {
      display_name: spec.displayName,
      city: spec.city ?? null,
    },
  });

  if (error) {
    throw new Error(`Gagal membuat ${spec.email}: ${error.message}`);
  }
  if (!data.user) {
    throw new Error(`Supabase tidak mengembalikan user untuk ${spec.email}.`);
  }

  return { user: data.user, created: true };
}

async function main() {
  const { error: orgError } = await admin
    .from("organizations")
    .upsert(organizations, { onConflict: "id" });
  if (orgError) {
    throw new Error(`Gagal menyiapkan organisasi demo: ${orgError.message}`);
  }

  const summary = [];

  for (const spec of users) {
    const { user, created } = await ensureUser(spec);

    const { error: profileError } = await admin
      .from("profiles")
      .upsert(
        { id: user.id, display_name: spec.displayName, city: spec.city ?? null },
        { onConflict: "id" },
      );
    if (profileError) {
      throw new Error(`Gagal menyiapkan profil ${spec.email}: ${profileError.message}`);
    }

    if (spec.membership) {
      const { error } = await admin.from("memberships").upsert(
        {
          user_id: user.id,
          org_id: spec.membership.orgId,
          role: spec.membership.role,
        },
        { onConflict: "user_id,org_id" },
      );
      if (error) {
        throw new Error(`Gagal menyiapkan membership ${spec.email}: ${error.message}`);
      }
    }

    if (spec.staffRole) {
      const { error } = await admin
        .from("staff_roles")
        .upsert(
          { user_id: user.id, role: spec.staffRole },
          { onConflict: "user_id,role" },
        );
      if (error) {
        throw new Error(`Gagal menyiapkan staff role ${spec.email}: ${error.message}`);
      }
    }

    for (const pointId of spec.pointIds ?? []) {
      const { error } = await admin
        .from("point_assignments")
        .upsert({ user_id: user.id, point_id: pointId }, { onConflict: "user_id,point_id" });
      if (error) {
        throw new Error(`Gagal menyiapkan penugasan point ${spec.email}: ${error.message}`);
      }
    }

    summary.push({
      email: spec.email,
      role: spec.membership?.role ?? spec.staffRole ?? "CONSUMER",
      status: created ? "created" : "existing",
    });
  }

  console.log("Demo accounts ready (synthetic data only):");
  for (const row of summary) {
    console.log(`- ${row.email} | ${row.role} | ${row.status}`);
  }

  if (process.env.SEED_PASSWORD) {
    console.log("Password: menggunakan SEED_PASSWORD dari environment (tidak dicetak).");
  } else {
    console.log(`Password sementara (simpan aman, hanya dicetak sekali): ${password}`);
  }

  console.log("Akun baru memakai password ini; akun yang sudah ada tidak diubah.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
