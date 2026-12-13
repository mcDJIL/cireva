import type { Metadata } from "next";
import { AccessDenied } from "@/components/auth/access-denied";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWallet, listRedemptions, listRewards } from "@/lib/rewards/service";
import { RewardsWorkbench } from "@/components/consumer/rewards-workbench";
import type { RewardCategory } from "@/components/consumer/labels";

export const metadata: Metadata = {
  title: "Rewards & Saldo Poin",
};

export default async function RewardsPage() {
  const viewer = await requireRole(["CONSUMER"]);
  if (!viewer) return <AccessDenied />;
  const db = await createSupabaseServerClient();
  const [rewards, wallet, redemptions] = await Promise.all([
    listRewards(db).catch(() => []),
    getWallet(db).catch(() => ({ final_points: 0, pending_points: 0 })),
    listRedemptions(db, viewer.userId).catch(() => []),
  ]);
  return <RewardsWorkbench
    rewards={rewards.map((reward) => ({ ...reward, category: reward.category as RewardCategory }))}
    wallet={{ final_points: wallet.final_points, pending_points: wallet.pending_points }}
    redemptions={redemptions.map((item) => ({ ...item, category: item.category as RewardCategory }))}
    consumerName={viewer.displayName}
  />;
}

export const instant = false;
