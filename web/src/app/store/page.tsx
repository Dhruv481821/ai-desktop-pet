import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import MobileAppNav from "@/components/MobileAppNav";
import NavbarAuth from "@/components/NavbarAuth";
import NavbarMessages from "@/components/NavbarMessages";
import NavbarNotifications from "@/components/NavbarNotifications";
import PetStoreClient from "@/components/PetStoreClient";
import { isAuthorizedAdmin } from "@/lib/adminAuth";
import { loadPetCatalogCached } from "@/lib/catalogCache";
import { FREE_STARTER_IDS } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createSupabaseServerClient,
  hasSupabaseAuthCookie,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MobileStorePage() {
  const hasAuthCookie = await hasSupabaseAuthCookie();
  const supabase = hasAuthCookie ? await createSupabaseServerClient() : null;
  const admin = createSupabaseAdminClient();

  const [pets, authUser] = await Promise.all([
    loadPetCatalogCached(),
    supabase
      ? supabase.auth.getUser().then((r) => r.data.user ?? null).catch(() => null)
      : Promise.resolve(null),
  ]);

  const initialEmail = authUser?.email ?? null;
  const initialAvatarUrl =
    typeof authUser?.user_metadata?.avatar_url === "string"
      ? authUser.user_metadata.avatar_url
      : null;
  const initialActivePetId =
    typeof authUser?.user_metadata?.active_pet_id === "string" &&
    authUser.user_metadata.active_pet_id
      ? authUser.user_metadata.active_pet_id
      : "fox";

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  let initialHasVip = false;
  let initialPromoClaimed = false;
  let initialPromoRemaining = 100;

  const [promoCountRes, unlockedRes, subRes, promoClaimRes, isAdmin] =
    await Promise.all([
      admin
        ? admin
            .from("launch_promo_claims")
            .select("user_id", { count: "exact", head: true })
        : Promise.resolve({ count: 0 }),
      authUser && supabase
        ? supabase
            .from("user_unlocked_pets")
            .select("pet_id")
            .eq("user_id", authUser.id)
        : Promise.resolve({ data: null }),
      authUser && supabase
        ? supabase
            .from("subscriptions")
            .select("status, current_period_end")
            .eq("user_id", authUser.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      authUser && admin
        ? admin
            .from("launch_promo_claims")
            .select("user_id, pet_id")
            .eq("user_id", authUser.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      authUser?.email ? isAuthorizedAdmin(authUser.email) : Promise.resolve(false),
    ]);

  if (typeof promoCountRes.count === "number") {
    initialPromoRemaining = Math.max(0, 100 - promoCountRes.count);
  }
  for (const row of unlockedRes.data ?? []) {
    if (row.pet_id) unlockedSet.add(row.pet_id);
  }
  if (
    (subRes.data?.status === "active" &&
      (!subRes.data.current_period_end ||
        new Date(subRes.data.current_period_end).getTime() > Date.now())) ||
    isAdmin
  ) {
    initialHasVip = true;
  }
  if (promoClaimRes.data || unlockedSet.size > FREE_STARTER_IDS.length) {
    initialPromoClaimed = true;
  }

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 pb-24">
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#090d1a]/90 border-b border-white/10 px-4 h-14 flex items-center justify-between gap-3">
        <Link
          href="/app"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4 text-orange-400" />
          App Home
        </Link>
        <span className="text-sm font-extrabold text-white">
          FoxPet <span className="text-orange-400">Store</span>
        </span>
        <div className="flex items-center gap-2">
          <NavbarNotifications initialSignedIn={Boolean(initialEmail)} />
          <NavbarMessages initialSignedIn={Boolean(initialEmail)} />
          <NavbarAuth
            initialEmail={initialEmail}
            initialAvatarUrl={initialAvatarUrl}
          />
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4">
        <PetStoreClient
          initialPets={pets}
          initialUnlockedIds={Array.from(unlockedSet)}
          initialUserEmail={initialEmail}
          initialActivePetId={initialActivePetId}
          initialHasVip={initialHasVip}
          initialPromoClaimed={initialPromoClaimed}
          initialPromoRemaining={initialPromoRemaining}
        />
      </main>

      <MobileAppNav />
    </div>
  );
}
