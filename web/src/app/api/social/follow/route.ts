import { NextResponse } from "next/server";
import {
  getFollowData,
  sanitizeHandle,
  toggleFollow,
} from "@/lib/socialStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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

  const [followData, usersRes] = await Promise.all([
    getFollowData(user.id),
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);

  const byId = new Map((usersRes.data?.users ?? []).map((u) => [u.id, u]));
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
    action?: "follow" | "unfollow";
  };

  const targetHandle = sanitizeHandle(body.targetHandle ?? "");
  const action = body.action === "unfollow" ? "unfollow" : "follow";

  const { data: usersRes } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });

  const targetUser = (usersRes?.users ?? []).find(
    (u) =>
      typeof u.user_metadata?.username === "string" &&
      sanitizeHandle(u.user_metadata.username) === targetHandle
  );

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
