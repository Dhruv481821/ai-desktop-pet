import Link from "next/link";
import { redirect } from "next/navigation";
import AdminDashboardClient from "@/components/AdminDashboardClient";
import { isAdminEmail } from "@/lib/adminAuth";
import { FALLBACK_PET_CATALOG, type PetCatalogItem } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AdminPage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) redirect("/auth");

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth");

  if (!isAdminEmail(user.email)) {
    return (
      <div className="min-h-screen bg-[#090d1a] text-slate-100 flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold text-rose-400">403 — Admin Only</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-md">
          Your account ({user.email}) is not listed in <code>ADMIN_EMAILS</code>.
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

  const admin = createSupabaseAdminClient();

  if (!admin) {
    return (
      <AdminDashboardClient
        adminEmail={user.email ?? "Admin"}
        stats={{
          totalPets: FALLBACK_PET_CATALOG.length,
          totalUnlocks: 0,
          activeVipCount: 0,
          totalRevenueInr: 0,
          promoClaimCount: 0,
        }}
        initialPets={FALLBACK_PET_CATALOG}
        promoClaims={[]}
        recentOrders={[]}
      />
    );
  }

  const [
    { data: pets },
    { count: unlockCount },
    { count: vipCount },
    { data: paidOrders },
    { data: recentOrders },
    { data: promoClaims, count: promoCount },
  ] = await Promise.all([
    admin.from("pet_catalog").select("*").order("sort_order", { ascending: true }),
    admin.from("user_unlocked_pets").select("id", { count: "exact", head: true }),
    admin
      .from("subscriptions")
      .select("user_id", { count: "exact", head: true })
      .eq("status", "active"),
    admin.from("payment_orders").select("amount_paise").eq("status", "paid"),
    admin
      .from("payment_orders")
      .select("id, user_id, item_type, pet_id, amount_paise, status, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
    admin
      .from("launch_promo_claims")
      .select("user_id, pet_id, claim_number, claimed_at", { count: "exact" })
      .order("claim_number", { ascending: false })
      .limit(20),
  ]);

  const totalRevenuePaise = (paidOrders ?? []).reduce(
    (sum, o) => sum + (o.amount_paise ?? 0),
    0
  );

  return (
    <AdminDashboardClient
      adminEmail={user.email ?? "Admin"}
      stats={{
        totalPets: (pets ?? []).length,
        totalUnlocks: unlockCount ?? 0,
        activeVipCount: vipCount ?? 0,
        totalRevenueInr: Math.round(totalRevenuePaise / 100),
        promoClaimCount: promoCount ?? 0,
      }}
      initialPets={(pets as PetCatalogItem[] | null) ?? FALLBACK_PET_CATALOG}
      promoClaims={promoClaims ?? []}
      recentOrders={recentOrders ?? []}
    />
  );
}
