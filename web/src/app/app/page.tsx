import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AppDashboardClient from "@/components/AppDashboardClient";
import { isAuthorizedAdmin } from "@/lib/adminAuth";
import { getEconomy } from "@/lib/economyStore";
import { FALLBACK_PET_CATALOG, FREE_STARTER_IDS } from "@/lib/pets";
import { sanitizeHandle } from "@/lib/socialStore";
import {
  createSupabaseServerClient,
  hasSupabaseAuthCookie,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MobileAppDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ mobile?: string }>;
}) {
  const [{ mobile }, reqHeaders] = await Promise.all([
    searchParams,
    headers(),
  ]);
  const ua = reqHeaders.get("user-agent") ?? "";
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  if (!isMobileUa && mobile !== "1") {
    redirect("/");
  }

  const hasAuthCookie = await hasSupabaseAuthCookie();
  const supabase = hasAuthCookie ? await createSupabaseServerClient() : null;
  const user = supabase
    ? await supabase.auth
        .getUser()
        .then((r) => r.data.user ?? null)
        .catch(() => null)
    : null;

  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const handle = user
    ? sanitizeHandle(
        typeof meta.username === "string" && meta.username.trim()
          ? meta.username
          : user.email?.split("@")[0] ?? "foxpetuser"
      )
    : "guest";
  const displayName =
    typeof meta.display_name === "string" && meta.display_name.trim()
      ? meta.display_name.trim()
      : handle;
  const avatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url
      ? meta.avatar_url
      : null;
  const activePetId =
    typeof meta.active_pet_id === "string" && meta.active_pet_id
      ? meta.active_pet_id
      : "fox";
  const streak = typeof meta.focus_streak === "number" ? meta.focus_streak : 0;

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  const [isAdmin, unlockedRowsRes, economy] = await Promise.all([
    user ? isAuthorizedAdmin(user.email) : Promise.resolve(false),
    user && supabase
      ? supabase.from("user_unlocked_pets").select("pet_id").eq("user_id", user.id)
      : Promise.resolve({ data: null }),
    user
      ? getEconomy(user.id)
      : Promise.resolve({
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
        }),
  ]);

  if (isAdmin) {
    for (const p of FALLBACK_PET_CATALOG) {
      unlockedSet.add(p.id);
    }
  } else {
    for (const r of unlockedRowsRes.data ?? []) {
      if (r.pet_id) unlockedSet.add(r.pet_id);
    }
  }

  const unlockedPets = FALLBACK_PET_CATALOG.filter((p) =>
    unlockedSet.has(p.id)
  );

  return (
    <AppDashboardClient
      isSignedIn={Boolean(user)}
      displayName={displayName}
      handle={handle}
      avatarUrl={avatarUrl}
      initialActivePetId={activePetId}
      unlockedPets={unlockedPets}
      initialEconomy={economy}
      initialStreak={streak}
    />
  );
}
