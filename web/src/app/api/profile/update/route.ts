import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function sanitizeHandle(raw: string): string {
  const clean = raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return clean.slice(0, 32) || "foxpetuser";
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
  const ext =
    match[1].toLowerCase() === "png"
      ? "png"
      : match[1].toLowerCase() === "webp"
      ? "webp"
      : "jpg";
  const contentType = `image/${ext === "jpg" ? "jpeg" : ext}`;
  const buffer = Buffer.from(match[2], "base64");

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
      username?: string;
      pronouns?: string;
      gender?: string;
      bio?: string;
      focusGoal?: string;
      avatarUrl?: string;
      links?: { label?: string; url?: string }[];
      bannerTheme?: string;
      bannerMusic?: { title?: string; artist?: string; url?: string };
    };

    const displayName = (body.displayName ?? "").trim().slice(0, 50);
    if (displayName.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const finalUsername = sanitizeHandle(body.username?.trim() || displayName);
    const pronouns = (body.pronouns ?? "").trim().slice(0, 30);
    const gender = (body.gender ?? "").trim().slice(0, 30);
    const bio = (body.bio ?? "").trim().slice(0, 240);
    const focusGoal = (body.focusGoal ?? "").trim().slice(0, 100);
    const bannerTheme = (body.bannerTheme ?? "sunset").trim().slice(0, 24);

    const safeLinks = Array.isArray(body.links)
      ? body.links
          .slice(0, 4)
          .map((l) => ({
            label: (l.label ?? "").trim().slice(0, 24),
            url: (l.url ?? "").trim().slice(0, 160),
          }))
          .filter((l) => l.label && /^https?:\/\//i.test(l.url))
      : undefined;

    const safeMusic = body.bannerMusic
      ? {
          title: (body.bannerMusic.title ?? "").trim().slice(0, 60),
          artist: (body.bannerMusic.artist ?? "").trim().slice(0, 50),
          url: /^https?:\/\//i.test((body.bannerMusic.url ?? "").trim())
            ? (body.bannerMusic.url ?? "").trim().slice(0, 160)
            : "",
        }
      : undefined;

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
      finalAvatarUrl = await uploadAvatarToStorage(
        admin,
        user.id,
        finalAvatarUrl
      );
    }

    // Enforce universal uniqueness for @username
    let page = 1;
    while (page <= 10) {
      const { data: listRes, error: listErr } =
        await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (listErr || !listRes?.users?.length) break;

      const conflict = listRes.users.find((other) => {
        if (other.id === user.id) return false;
        const otherHandle =
          typeof other.user_metadata?.username === "string"
            ? other.user_metadata.username.trim().toLowerCase()
            : "";
        return Boolean(otherHandle && otherHandle === finalUsername);
      });

      if (conflict) {
        return NextResponse.json(
          {
            error: `Username @${finalUsername} is already taken. Please choose another.`,
          },
          { status: 409 }
        );
      }

      if (listRes.users.length < 200) break;
      page += 1;
    }

    const prevMeta = { ...(user.user_metadata ?? {}) };
    delete prevMeta.highlight_images;
    delete prevMeta.connected_apps;
    delete prevMeta.favorite_songs;

    const updatedMeta: Record<string, unknown> = {
      ...prevMeta,
      display_name: displayName,
      username: finalUsername,
      pronouns,
      gender,
      bio,
      focus_goal: focusGoal,
      banner_theme: bannerTheme,
    };
    if (finalAvatarUrl !== undefined) {
      updatedMeta.avatar_url = finalAvatarUrl;
    }
    if (safeLinks !== undefined) {
      updatedMeta.links = safeLinks;
    }
    if (safeMusic !== undefined) {
      updatedMeta.banner_music = safeMusic;
    }

    const { error: updateErr } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: updatedMeta,
    });

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    await supabase.auth.refreshSession();

    return NextResponse.json({
      ok: true,
      displayName,
      username: finalUsername,
      pronouns,
      gender,
      bio,
      focusGoal,
      avatarUrl: finalAvatarUrl,
      links: safeLinks,
      bannerTheme,
      bannerMusic: safeMusic,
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
