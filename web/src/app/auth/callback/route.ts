import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";
  const safeNext = next.startsWith("/") ? next : "/";

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        const meta = data.user.user_metadata ?? {};
        const hasBigAvatar =
          typeof meta.avatar_url === "string" &&
          meta.avatar_url.startsWith("data:");
        const hasLegacyMeta =
          "highlight_images" in meta ||
          "connected_apps" in meta ||
          "favorite_songs" in meta;

        if (hasBigAvatar || hasLegacyMeta) {
          const admin = createSupabaseAdminClient();
          if (admin) {
            const slim = { ...meta };
            if (hasBigAvatar) delete slim.avatar_url;
            delete slim.highlight_images;
            delete slim.connected_apps;
            delete slim.favorite_songs;
            await admin.auth.admin
              .updateUserById(data.user.id, { user_metadata: slim })
              .catch(() => null);
            await supabase.auth.refreshSession().catch(() => null);
          }
        }
        const hasName =
          typeof meta.display_name === "string" &&
          meta.display_name.trim().length > 0;
        const needsOnboarding = meta.profile_completed !== true && !hasName;
        const dest = needsOnboarding
          ? `/onboarding?next=${encodeURIComponent(safeNext)}`
          : safeNext;
        return NextResponse.redirect(`${origin}${dest}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/?auth_error=callback_failed`);
}
