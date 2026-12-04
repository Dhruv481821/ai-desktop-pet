import { NextResponse } from "next/server";
import {
  addNotification,
  getFollowData,
  sanitizeHandle,
  toggleFollow,
} from "@/lib/socialStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findUserByHandleFresh, getUserIndex } from "@/lib/userIndexCache";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [followData, userIndex] = await Promise.all([
    getFollowData(user.id),
    getUserIndex(admin),
  ]);

  const byId = userIndex.byId;
  const followerSet = new Set(followData.followers);

  const toPublicUser = (id: string) => {
    const u = byId.get(id);
    const meta = u?.user_metadata ?? {};
    const handle =
      typeof meta.username === "string" && meta.username.trim()
        ? sanitizeHandle(meta.username)
        : "foxpetuser";
    const name =
      (typeof meta.display_name === "string" && meta.display_name.trim()) ||
      `@${handle}`;
    const avatarUrl =
      typeof meta.avatar_url === "string" ? meta.avatar_url : "";
    return {
      id,
      handle,
      name,
      avatarUrl,
      isMutual: followerSet.has(id) && followData.following.includes(id),
    };
  };

  return NextResponse.json({
    ok: true,
    following: followData.following.map(toPublicUser),
    followers: followData.followers.map(toPublicUser),
    followingCount: followData.following.length,
    followersCount: followData.followers.length,
  });
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to add friends." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    targetHandle?: string;
    action?: "follow" | "unfollow" | "remove_follower";
  };

  const targetHandle = sanitizeHandle(body.targetHandle ?? "");
  const action =
    body.action === "unfollow" || body.action === "remove_follower"
      ? body.action
      : "follow";

  const targetUser = await findUserByHandleFresh(admin, targetHandle);

  if (!targetUser) {
    return NextResponse.json(
      { error: `User @${targetHandle} not found.` },
      { status: 404 }
    );
  }

  if (targetUser.id === user.id) {
    return NextResponse.json(
      { error: "You cannot follow yourself." },
      { status: 400 }
    );
  }

  const updated = await toggleFollow(user.id, targetUser.id, action);

  if (action === "follow") {
    const meMeta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const meHandle = sanitizeHandle(
      typeof meMeta.username === "string" && meMeta.username.trim()
        ? meMeta.username
        : user.email?.split("@")[0] ?? "foxpetuser"
    );
    const meName =
      typeof meMeta.display_name === "string" && meMeta.display_name.trim()
        ? meMeta.display_name.trim()
        : `@${meHandle}`;
    const meAvatar =
      typeof meMeta.avatar_url === "string" && meMeta.avatar_url
        ? meMeta.avatar_url
        : null;

    await addNotification(targetUser.id, {
      id: `follow-${user.id}-${Date.now()}`,
      type: "follow",
      actorId: user.id,
      actorHandle: meHandle,
      actorName: meName,
      actorAvatarUrl: meAvatar,
      text: "started following you",
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  const isFollowing = updated.following.includes(targetUser.id);
  const isMutual = isFollowing && updated.followers.includes(targetUser.id);

  return NextResponse.json({
    ok: true,
    isFollowing,
    isMutual,
    followingCount: updated.following.length,
    followersCount: updated.followers.length,
  });
}
