import Link from "next/link";
import { redirect } from "next/navigation";
import AdminDashboardClient from "@/components/AdminDashboardClient";
import {
  getDelegatedAdmins,
  isAuthorizedAdmin,
  isHeadAdminEmail,
} from "@/lib/adminAuth";
import {
  FALLBACK_PET_CATALOG,
  FREE_STARTER_IDS,
  type PetCatalogItem,
} from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/auth");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth");

  const authorized = await isAuthorizedAdmin(user.email);
  if (!authorized) {
    return (
      <div className="min-h-screen bg-[#090d1a] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-rose-400">403 — Admin Only</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-md">
          Only the Head Admin or authorized admins can access this dashboard.
        </p>
        <Link
          href="/profile"
          className="mt-4 px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white"
        >
          Back to Profile
        </Link>
      </div>
    );
  }

  const adminName =
    (typeof user.user_metadata?.display_name === "string" &&
      user.user_metadata.display_name.trim()) ||
    "Admin";
  const isHeadAdmin = isHeadAdminEmail(user.email);
  const admin = createSupabaseAdminClient();

  if (!admin) {
    return (
      <AdminDashboardClient
        adminName={adminName}
        isHeadAdmin={isHeadAdmin}
        initialDelegatedAdmins={[]}
        stats={{
          totalPets: FALLBACK_PET_CATALOG.length,
          totalUnlocks: FREE_STARTER_IDS.length,
          activeVipCount: 0,
          totalRevenueInr: 0,
          promoClaimCount: 0,
        }}
        initialPets={FALLBACK_PET_CATALOG}
        promoClaims={[]}
        recentOrders={[]}
        feedbackList={[]}
      />
    );
  }

  const [
    { data: pets },
    { data: unlockRows },
    { count: vipCount },
    { data: paidOrders },
    { data: recentOrders },
    { data: promoClaims, count: promoCount },
    { data: feedbackRows },
    usersRes,
    delegatedAdmins,
  ] = await Promise.all([
    admin.from("pet_catalog").select("*").order("sort_order", { ascending: true }),
    admin.from("user_unlocked_pets").select("user_id, pet_id"),
    admin
      .from("subscriptions")
      .select("user_id", { count: "exact", head: true })
      .eq("status", "active"),
    admin.from("payment_orders").select("amount_paise").eq("status", "paid"),
    admin
      .from("payment_orders")
      .select("id, user_id, item_type, pet_id, amount_paise, status, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("launch_promo_claims")
      .select("user_id, pet_id, claim_number, claimed_at", { count: "exact" })
      .order("claim_number", { ascending: false })
      .limit(100),
    admin
      .from("user_feedback")
      .select("id, name, email, category, message, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
    getDelegatedAdmins(),
  ]);

  const userCount = usersRes.data?.users?.length ?? 1;
  // Count each user's 3 Free Starter pets + any extra unlocked pets in user_unlocked_pets
  const extraUnlockPairs = new Set<string>();
  for (const r of unlockRows ?? []) {
    if (r.user_id && r.pet_id) {
      extraUnlockPairs.add(`${r.user_id}:${r.pet_id}`);
    }
  }
  const totalUnlocks = userCount * FREE_STARTER_IDS.length + extraUnlockPairs.size;

  const totalRevenuePaise = (paidOrders ?? []).reduce(
    (sum, o) => sum + (o.amount_paise ?? 0),
    0
  );

  return (
    <AdminDashboardClient
      adminName={adminName}
      isHeadAdmin={isHeadAdmin}
      initialDelegatedAdmins={delegatedAdmins}
      stats={{
        totalPets: (pets ?? []).length,
        totalUnlocks,
        activeVipCount: vipCount ?? 0,
        totalRevenueInr: Math.round(totalRevenuePaise / 100),
        promoClaimCount: promoCount ?? 0,
      }}
      initialPets={(pets as PetCatalogItem[] | null) ?? FALLBACK_PET_CATALOG}
      promoClaims={promoClaims ?? []}
      recentOrders={recentOrders ?? []}
      feedbackList={feedbackRows ?? []}
    />
  );
}
