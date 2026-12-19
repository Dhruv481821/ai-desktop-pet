import { readAllMoments } from "@/app/api/feed/route";
import FeedClient from "@/components/FeedClient";
import { getEconomy } from "@/lib/economyStore";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { getFollowData, sanitizeHandle } from "@/lib/socialStore";
import {
  createSupabaseServerClient,
  hasSupabaseAuthCookie,
} from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const hasAuthCookie = await hasSupabaseAuthCookie();
  const supabase = hasAuthCookie ? await createSupabaseServerClient() : null;
  const [user, rawMoments] = await Promise.all([
    supabase
      ? supabase.auth
          .getUser()
          .then((r) => r.data.user ?? null)
          .catch(() => null)
      : Promise.resolve(null),
    readAllMoments(),
  ]);

  const now = Date.now();
  const moments = rawMoments.filter((m) => {
    if (!m.scheduledFor) return true;
    const ms = new Date(m.scheduledFor).getTime();
    if (Number.isNaN(ms) || ms <= now) return true;
    return Boolean(user && m.userId === user.id);
  });

  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const myHandle = user
    ? sanitizeHandle(
        typeof meta.username === "string" && meta.username.trim()
          ? meta.username
          : user.email?.split("@")[0] ?? "foxpetuser"
      )
    : "guest";
  const myName =
    typeof meta.display_name === "string" && meta.display_name.trim()
      ? meta.display_name.trim()
      : myHandle;
  const initialAvatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url
      ? meta.avatar_url
      : null;

  const activePetId =
    typeof meta.active_pet_id === "string" && meta.active_pet_id
      ? meta.active_pet_id
      : "fox";
  const pet =
    FALLBACK_PET_CATALOG.find((p) => p.id === activePetId) ??
    FALLBACK_PET_CATALOG[0];

  const [econ, followData] = await Promise.all([
    user ? getEconomy(user.id) : Promise.resolve(null),
    user ? getFollowData(user.id) : Promise.resolve({ following: [], followers: [] }),
  ]);

  return (
    <FeedClient
      isSignedIn={Boolean(user)}
      initialEmail={user?.email ?? null}
      initialAvatarUrl={initialAvatarUrl}
      myUserId={user?.id ?? ""}
      myHandle={myHandle}
      myName={myName}
      myPetName={pet.name}
      myPetImage={pet.preview_image_url || "/assets/fox.png"}
      myLevel={econ?.level ?? 1}
      myStreak={typeof meta.focus_streak === "number" ? meta.focus_streak : 0}
      myFocusMinutes={econ?.totalFocusMinutes ?? 0}
      initialFollowingIds={followData.following}
      initialMoments={moments}
    />
  );
}
