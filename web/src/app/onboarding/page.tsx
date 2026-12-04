import { redirect } from "next/navigation";
import OnboardingClient from "@/components/OnboardingClient";
import { sanitizeHandle } from "@/lib/socialStore";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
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

  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") ? next : "/";

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const hasName =
    typeof meta.display_name === "string" && meta.display_name.trim().length > 0;
  if (meta.profile_completed === true || hasName) {
    redirect(safeNext);
  }

  const defaultUsername = sanitizeHandle(
    typeof meta.username === "string" && meta.username.trim()
      ? meta.username
      : user.email?.split("@")[0] ?? "foxpetuser"
  );

  return (
    <OnboardingClient
      defaultUsername={defaultUsername}
      nextPath={safeNext}
    />
  );
}
