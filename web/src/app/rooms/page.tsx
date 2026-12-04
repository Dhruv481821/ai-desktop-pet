import RoomsClient from "@/components/RoomsClient";
import { getEconomy } from "@/lib/economyStore";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { sanitizeHandle } from "@/lib/socialStore";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function RoomsPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  const initialRoomCode = code ? code.trim().slice(0, 32) : null;
  const supabase = await createSupabaseServerClient();
  const user = supabase
    ? await supabase.auth
        .getUser()
        .then((r) => r.data.user ?? null)
        .catch(() => null)
    : null;

  const myUserId = user?.id ?? `guest-${Math.random().toString(36).slice(2, 8)}`;
  const myHandle = user
    ? sanitizeHandle(
        typeof user.user_metadata?.username === "string" &&
          user.user_metadata.username.trim()
          ? user.user_metadata.username
          : user.email?.split("@")[0] ?? "foxpetuser"
      )
    : "guest";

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
    <RoomsClient
      initialEmail={user?.email ?? null}
      initialAvatarUrl={
        typeof user?.user_metadata?.avatar_url === "string"
          ? user.user_metadata.avatar_url
          : null
      }
      myUserId={myUserId}
      myHandle={myHandle}
      myPetName={pet.name}
      myPetImage={pet.preview_image_url || "/assets/fox.png"}
      myLevel={econ?.level ?? 1}
      initialRoomCode={initialRoomCode}
    />
  );
}
