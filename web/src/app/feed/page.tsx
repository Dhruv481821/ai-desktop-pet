import FeedClient from "@/components/FeedClient";
import { getEconomy } from "@/lib/economyStore";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MomentItem } from "@/app/api/feed/route";

export const dynamic = "force-dynamic";

async function loadInitialMoments(): Promise<MomentItem[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data, error } = await admin.storage
    .from("social")
    .download("feed/moments.json");
  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text()) as { moments?: MomentItem[] };
    return Array.isArray(parsed.moments) ? parsed.moments : [];
  } catch {
    return [];
  }
}

export default async function FeedPage() {
  const supabase = await createSupabaseServerClient();
  const [user, moments] = await Promise.all([
    supabase
      ? supabase.auth
          .getUser()
          .then((r) => r.data.user ?? null)
          .catch(() => null)
      : Promise.resolve(null),
    loadInitialMoments(),
  ]);

  const activePetId =
    typeof user?.user_metadata?.active_pet_id === "string" &&
    user.user_metadata.active_pet_id
      ? user.user_metadata.active_pet_id
      : "fox";
  const pet =
    FALLBACK_PET_CATALOG.find((p) => p.id === activePetId) ??
    FALLBACK_PET_CATALOG[0];
  const econ = user ? await getEconomy(user.id) : null;

  return (
    <FeedClient
      isSignedIn={Boolean(user)}
      myUserId={user?.id ?? ""}
      myPetName={pet.name}
      myPetImage={pet.preview_image_url || "/assets/fox.png"}
      myLevel={econ?.level ?? 1}
      initialMoments={moments}
    />
  );
}
