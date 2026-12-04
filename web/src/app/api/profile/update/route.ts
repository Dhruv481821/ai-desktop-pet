import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function toAutoHandle(displayName: string, fallbackEmail: string): string {
  const raw = (displayName || fallbackEmail.split("@")[0] || "foxpetuser")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return raw.slice(0, 32) || "foxpetuser";
}

export async function POST(req: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const admin = createSupabaseAdminClient();
    if (!supabase || !admin) {
      return NextResponse.json(
        { error: "Profile service unavailable." },
        { status: 503 }
      );
    }

    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = (await req.json()) as {
      displayName?: string;
      bio?: string;
      focusGoal?: string;
      avatarUrl?: string;
    };

    const displayName = (body.displayName ?? "").trim().slice(0, 50);
    if (displayName.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const autoUsername = toAutoHandle(displayName, user.email ?? "");
    const bio = (body.bio ?? "").trim().slice(0, 240);
    const focusGoal = (body.focusGoal ?? "").trim().slice(0, 100);
    const avatarUrl = typeof body.avatarUrl === "string" ? body.avatarUrl.trim() : undefined;

    if (
      avatarUrl &&
      avatarUrl.length > 0 &&
      (!/^data:image\/(jpeg|png|webp);base64,/i.test(avatarUrl) ||
        avatarUrl.length > 180_000)
    ) {
      return NextResponse.json(
        { error: "Invalid or oversized profile photo." },
        { status: 400 }
      );
    }

    // Enforce universal uniqueness across all users for both display_name and @username
    const normalizedDisplay = displayName.toLowerCase();
    let page = 1;
    while (page <= 10) {
      const { data: listRes, error: listErr } =
        await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (listErr || !listRes?.users?.length) break;

      const conflict = listRes.users.find((other) => {
        if (other.id === user.id) return false;
        const otherName =
          typeof other.user_metadata?.display_name === "string"
            ? other.user_metadata.display_name.trim().toLowerCase()
            : "";
        const otherHandle =
          typeof other.user_metadata?.username === "string"
            ? other.user_metadata.username.trim().toLowerCase()
            : toAutoHandle(otherName, other.email ?? "");
        return (
          (otherName && otherName === normalizedDisplay) ||
          otherHandle === autoUsername
        );
      });

      if (conflict) {
        return NextResponse.json(
          {
            error: `The name "${displayName}" (@${autoUsername}) is already taken. Please choose a unique name.`,
          },
          { status: 409 }
        );
      }

      if (listRes.users.length < 200) break;
      page += 1;
    }

    const updatedMeta: Record<string, unknown> = {
      ...(user.user_metadata ?? {}),
      display_name: displayName,
      username: autoUsername,
      bio,
      focus_goal: focusGoal,
    };
    if (avatarUrl !== undefined) {
      updatedMeta.avatar_url = avatarUrl;
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: updatedMeta,
    });

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      displayName,
      username: autoUsername,
      bio,
      focusGoal,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}
