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
    { data: ordersRows },
    promoCountRes,
    promoClaimRes,
  ] = await Promise.all([
    supabase
      .from("pet_catalog")
      .select("*")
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
    supabase
      .from("payment_orders")
      .select("id, item_type, pet_id, amount_paise, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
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

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  for (const row of unlockedRows ?? []) {
    unlockedSet.add(row.pet_id);
  }

  const vipActive =
    subRow?.status === "active" &&
    (!subRow.current_period_end ||
      new Date(subRow.current_period_end).getTime() > Date.now());

  const promoRemaining = Math.max(0, 100 - (promoCountRes.count ?? 0));

  const initialActivePetId =
    typeof user.user_metadata?.active_pet_id === "string"
      ? user.user_metadata.active_pet_id
      : "fox";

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
        createdAt: user.created_at ?? "",
        displayName:
          typeof user.user_metadata?.display_name === "string"
            ? user.user_metadata.display_name
            : "",
        username:
          typeof user.user_metadata?.username === "string"
            ? user.user_metadata.username
            : "",
        bio:
          typeof user.user_metadata?.bio === "string"
            ? user.user_metadata.bio
            : "",
        avatarUrl:
          typeof user.user_metadata?.avatar_url === "string"
            ? user.user_metadata.avatar_url
            : "",
        focusGoal:
          typeof user.user_metadata?.focus_goal === "string"
            ? user.user_metadata.focus_goal
            : "",
        connectedApps:
          user.user_metadata?.connected_apps &&
          typeof user.user_metadata.connected_apps === "object"
            ? (user.user_metadata.connected_apps as {
                spotify?: string;
                youtube?: string;
                github?: string;
                discord?: string;
              })
            : {},
        favoriteSongs: Array.isArray(user.user_metadata?.favorite_songs)
          ? (user.user_metadata.favorite_songs as {
              id: string;
              title: string;
              artist: string;
              url?: string;
            }[])
          : [],
        highlightImages:
          user.user_metadata?.highlight_images &&
          typeof user.user_metadata.highlight_images === "object"
            ? (user.user_metadata.highlight_images as Record<string, string>)
            : {},
      }}
      isAdmin={await isAuthorizedAdmin(user.email)}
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
      orders={ordersRows ?? []}
    />
  );
}
