import SettingsClient from "@/components/SettingsClient";
import { sanitizeHandle } from "@/lib/socialStore";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient();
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

  return (
    <SettingsClient
      isSignedIn={Boolean(user)}
      displayName={displayName}
      handle={handle}
      avatarUrl={avatarUrl}
    />
  );
}
