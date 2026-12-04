import { redirect } from "next/navigation";
import ProfileClient from "@/components/ProfileClient";
import { isAuthorizedAdmin } from "@/lib/adminAuth";
import {
  FALLBACK_PET_CATALOG,
  FREE_STARTER_IDS,
  type PetCatalogItem,
} from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ProfilePage() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    redirect("/auth");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/auth");
  }

  const admin = createSupabaseAdminClient();
  const [
    { data: catalogRows },
    { data: unlockedRows },
    { data: subRow },
    isAdmin,
    promoCountRes,
    promoClaimRes,
  ] = await Promise.all([
    supabase
      .from("pet_catalog")
      .select(
        "id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase
      .from("user_unlocked_pets")
      .select("pet_id")
      .eq("user_id", user.id),
    supabase
      .from("subscriptions")
      .select("plan, status, current_period_end")
      .eq("user_id", user.id)
      .maybeSingle(),
    isAuthorizedAdmin(user.email),
    admin
      ? admin
          .from("launch_promo_claims")
          .select("user_id", { count: "exact", head: true })
      : Promise.resolve({ count: 0 }),
    admin
      ? admin
          .from("launch_promo_claims")
          .select("pet_id, claim_number")
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const promoRemaining = Math.max(0, 100 - (promoCountRes.count ?? 0));

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  for (const row of unlockedRows ?? []) {
    unlockedSet.add(row.pet_id);
  }

  const vipActive =
    subRow?.status === "active" &&
    (!subRow.current_period_end ||
      new Date(subRow.current_period_end).getTime() > Date.now());

  const meta = user.user_metadata ?? {};
  const initialActivePetId =
    typeof meta.active_pet_id === "string" ? meta.active_pet_id : "fox";

  const fallbackImgMap = new Map(
    FALLBACK_PET_CATALOG.map((p) => [p.id, p.preview_image_url])
  );
  const enrichedPets = (
    (catalogRows as PetCatalogItem[] | null) ?? FALLBACK_PET_CATALOG
  ).map((p) => ({
    ...p,
    preview_image_url: p.preview_image_url ?? fallbackImgMap.get(p.id) ?? null,
  }));

  return (
    <ProfileClient
      user={{
        id: user.id,
        email: user.email ?? "User",
        displayName:
          typeof meta.display_name === "string" ? meta.display_name : "",
        username: typeof meta.username === "string" ? meta.username : "",
        pronouns: typeof meta.pronouns === "string" ? meta.pronouns : "",
        gender: typeof meta.gender === "string" ? meta.gender : "",
        bio: typeof meta.bio === "string" ? meta.bio : "",
        avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : "",
        focusGoal: typeof meta.focus_goal === "string" ? meta.focus_goal : "",
        links: Array.isArray(meta.links)
          ? (meta.links as { label: string; url: string }[])
          : [],
        bannerTheme:
          typeof meta.banner_theme === "string" ? meta.banner_theme : "sunset",
        bannerMusic:
          meta.banner_music && typeof meta.banner_music === "object"
            ? (meta.banner_music as {
                title?: string;
                artist?: string;
                url?: string;
              })
            : {},
        focusStreak:
          typeof meta.focus_streak === "number" ? meta.focus_streak : 0,
        lastCheckin:
          typeof meta.focus_last_checkin === "string"
            ? meta.focus_last_checkin
            : "",
        referralCount:
          typeof meta.referral_count === "number" ? meta.referral_count : 0,
        referralClaimed: Boolean(meta.referral_reward_claimed),
        referredBy:
          typeof meta.referred_by === "string" ? meta.referred_by : "",
        petAccessory:
          typeof meta.pet_accessory === "string" ? meta.pet_accessory : "none",
      }}
      isAdmin={isAdmin}
      vipActive={Boolean(vipActive)}
      vipPlan={subRow?.plan ?? "free"}
      initialActivePetId={initialActivePetId}
      unlockedPetIds={Array.from(unlockedSet)}
      allPets={enrichedPets}
      promoRemaining={promoRemaining}
      promoClaim={
        (promoClaimRes.data as { pet_id: string; claim_number: number } | null) ??
        null
      }
      orders={[]}
    />
  );
}
