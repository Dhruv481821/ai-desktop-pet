import { NextResponse } from "next/server";
import {
  appendChatMessage,
  getBlockedIds,
  getChatMessages,
  sanitizeHandle,
} from "@/lib/socialStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findUserByHandleFresh } from "@/lib/userIndexCache";

export const dynamic = "force-dynamic";

async function resolveTarget(targetHandle: string) {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  return findUserByHandleFresh(admin, targetHandle);
}

export async function GET(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const withHandle = searchParams.get("with") ?? "";
  const targetUser = await resolveTarget(withHandle);
  if (!targetUser) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const messages = await getChatMessages(user.id, targetUser.id);
  const meta = targetUser.user_metadata ?? {};
  const peerHandle = sanitizeHandle(
    typeof meta.username === "string" && meta.username.trim()
      ? meta.username
      : targetUser.email?.split("@")[0] ?? "foxpetuser"
  );
  const peerName =
    typeof meta.display_name === "string" && meta.display_name.trim()
      ? meta.display_name.trim()
      : `@${peerHandle}`;
  const peerAvatarUrl =
    typeof meta.avatar_url === "string" ? meta.avatar_url : null;

  return NextResponse.json({
    ok: true,
    meId: user.id,
    messages,
    peer: {
      id: targetUser.id,
      handle: peerHandle,
      name: peerName,
      avatarUrl: peerAvatarUrl,
    },
  });
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to chat." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    targetHandle?: string;
    text?: string;
  };
  const text = (body.text ?? "").trim().slice(0, 500);
  if (!text) {
    return NextResponse.json({ error: "Message is empty." }, { status: 400 });
  }

  const targetUser = await resolveTarget(body.targetHandle ?? "");
  if (!targetUser) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const [myBlocked, theirBlocked] = await Promise.all([
    getBlockedIds(user.id),
    getBlockedIds(targetUser.id),
  ]);
  if (myBlocked.includes(targetUser.id) || theirBlocked.includes(user.id)) {
    return NextResponse.json(
      { error: "Messaging is unavailable because one of you has blocked the other." },
      { status: 403 }
    );
  }

  const myHandle =
    typeof user.user_metadata?.username === "string" &&
    user.user_metadata.username.trim()
      ? sanitizeHandle(user.user_metadata.username)
      : "foxpetuser";

  const messages = await appendChatMessage(user.id, targetUser.id, {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    senderId: user.id,
    senderHandle: myHandle,
    text,
    createdAt: new Date().toISOString(),
  });

  const meta = targetUser.user_metadata ?? {};
  const peerHandle = sanitizeHandle(
    typeof meta.username === "string" && meta.username.trim()
      ? meta.username
      : targetUser.email?.split("@")[0] ?? "foxpetuser"
  );
  const peerName =
    typeof meta.display_name === "string" && meta.display_name.trim()
      ? meta.display_name.trim()
      : `@${peerHandle}`;
  const peerAvatarUrl =
    typeof meta.avatar_url === "string" ? meta.avatar_url : null;

  return NextResponse.json({
    ok: true,
    meId: user.id,
    messages,
    peer: {
      id: targetUser.id,
      handle: peerHandle,
      name: peerName,
      avatarUrl: peerAvatarUrl,
    },
  });
}
