import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function toAutoHandle(displayName: string): string {
  const raw = (displayName || "foxpetuser")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return raw.slice(0, 32) || "foxpetuser";
}

async function uploadAvatarToStorage(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  userId: string,
  dataUrl: string
): Promise<string> {
  const match = /^data:image\/(jpeg|png|webp);base64,(.+)$/i.exec(dataUrl);
  if (!match) {
    throw new Error("Invalid image format.");
  }
  const ext = match[1].toLowerCase() === "png" ? "png" : match[1].toLowerCase() === "webp" ? "webp" : "jpg";
  const contentType = `image/${ext === "jpg" ? "jpeg" : ext}`;
  const buffer = Buffer.from(match[2], "base64");

  // Ensure public avatars bucket exists (safe if already created)
  await admin.storage.createBucket("avatars", { public: true }).catch(() => null);

  const filePath = `${userId}.${ext}`;
  const { error: uploadErr } = await admin.storage
    .from("avatars")
    .upload(filePath, buffer, { contentType, upsert: true });

  if (uploadErr) {
    throw new Error(uploadErr.message);
  }

  const { data } = admin.storage.from("avatars").getPublicUrl(filePath);
  return `${data.publicUrl}?v=${Date.now()}`;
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

    const autoUsername = toAutoHandle(displayName);
    const bio = (body.bio ?? "").trim().slice(0, 240);
    const focusGoal = (body.focusGoal ?? "").trim().slice(0, 100);
    let finalAvatarUrl =
      typeof body.avatarUrl === "string" ? body.avatarUrl.trim() : undefined;

    if (finalAvatarUrl && finalAvatarUrl.startsWith("data:")) {
      if (
        !/^data:image\/(jpeg|png|webp);base64,/i.test(finalAvatarUrl) ||
        finalAvatarUrl.length > 250_000
      ) {
        return NextResponse.json(
          { error: "Invalid or oversized profile photo." },
          { status: 400 }
        );
      }
      finalAvatarUrl = await uploadAvatarToStorage(admin, user.id, finalAvatarUrl);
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
            : "";
        return (
          (otherName && otherName === normalizedDisplay) ||
          (otherHandle && otherHandle === autoUsername)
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

    // Keep user_metadata strictly lean so auth cookies never exceed Vercel header limits
    const prevMeta = { ...(user.user_metadata ?? {}) };
    delete prevMeta.highlight_images;
    delete prevMeta.connected_apps;
    delete prevMeta.favorite_songs;

    const updatedMeta: Record<string, unknown> = {
      ...prevMeta,
      display_name: displayName,
      username: autoUsername,
      bio,
      focus_goal: focusGoal,
    };
    if (finalAvatarUrl !== undefined) {
      updatedMeta.avatar_url = finalAvatarUrl;
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: updatedMeta,
    });

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    // Refresh session cookie immediately with slim metadata
    await supabase.auth.refreshSession();

    return NextResponse.json({
      ok: true,
      displayName,
      username: autoUsername,
      bio,
      focusGoal,
      avatarUrl: finalAvatarUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to update profile.",
      },
      { status: 500 }
    );
  }
}
