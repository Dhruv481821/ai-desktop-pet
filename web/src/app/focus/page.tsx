import FocusClient from "@/components/FocusClient";
import { isAuthorizedAdmin } from "@/lib/adminAuth";
import { getEconomy, xpForLevel } from "@/lib/economyStore";
import { FALLBACK_PET_CATALOG, FREE_STARTER_IDS } from "@/lib/pets";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function FocusPage() {
  const supabase = await createSupabaseServerClient();
  const user = supabase
    ? await supabase.auth
        .getUser()
        .then((r) => r.data.user ?? null)
        .catch(() => null)
    : null;

  const activePetId =
    typeof user?.user_metadata?.active_pet_id === "string" &&
    user.user_metadata.active_pet_id
      ? user.user_metadata.active_pet_id
      : "fox";
  const pet =
    FALLBACK_PET_CATALOG.find((p) => p.id === activePetId) ??
    FALLBACK_PET_CATALOG[0];

  const streak =
    typeof user?.user_metadata?.focus_streak === "number"
      ? user.user_metadata.focus_streak
      : 0;

  const economy = user
    ? await getEconomy(user.id)
    : {
        coins: 100,
        xp: 0,
        level: 1,
        totalFocusMinutes: 0,
        sessionsCompleted: 0,
        mood: "Happy" as const,
        questDate: new Date().toISOString().slice(0, 10),
        quests: {
          focus_session: false,
          social_connect: false,
          streak_checkin: false,
          claimed_bonus: false,
        },
      };

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  if (user && supabase) {
    const isAdmin = await isAuthorizedAdmin(user.email);
    if (isAdmin) {
      for (const p of FALLBACK_PET_CATALOG) {
        unlockedSet.add(p.id);
      }
    } else {
      const { data: rows } = await supabase
        .from("user_unlocked_pets")
        .select("pet_id")
        .eq("user_id", user.id);
      for (const r of rows ?? []) {
        if (r.pet_id) unlockedSet.add(r.pet_id);
      }
    }
  }

  return (
    <FocusClient
      isSignedIn={Boolean(user)}
      initialEmail={user?.email ?? null}
      initialAvatarUrl={
        typeof user?.user_metadata?.avatar_url === "string"
          ? user.user_metadata.avatar_url
          : null
      }
      initialActivePetId={pet.id}
      initialUnlockedIds={[...unlockedSet]}
      petName={pet.name}
      petImage={pet.preview_image_url || "/assets/fox.png"}
      initialEconomy={economy}
      initialCurrentLevelXp={xpForLevel(economy.level)}
      initialNextLevelXp={xpForLevel(Math.min(50, economy.level + 1))}
      initialStreak={streak}
    />
  );
}
