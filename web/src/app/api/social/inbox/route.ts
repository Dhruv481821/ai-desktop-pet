import { NextResponse } from "next/server";
import { getInbox, markInboxRead, sanitizeHandle } from "@/lib/socialStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getUserIndex, toPublicUserCard } from "@/lib/userIndexCache";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ totalUnread: 0, threads: [] });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ totalUnread: 0, threads: [] });
  }

  const [inbox, userIndex] = await Promise.all([
    getInbox(user.id),
    getUserIndex(admin),
  ]);

  let totalUnread = 0;
  const threads = inbox.threads
    .map((t) => {
      const peer = userIndex.byId.get(t.peerId);
      if (!peer) return null;
      const card = toPublicUserCard(peer);
      totalUnread += t.unreadCount;
      return {
        peerId: t.peerId,
        handle: card.handle,
        name: card.name,
        avatarUrl: card.avatarUrl,
        activePetId: card.activePetId,
        lastMessage: t.lastMessage,
        lastSenderId: t.lastSenderId,
        updatedAt: t.updatedAt,
        unreadCount: t.unreadCount,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return NextResponse.json({ totalUnread, threads });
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
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    peerHandle?: string;
  };
  const cleanHandle = sanitizeHandle(body.peerHandle ?? "");
  const userIndex = await getUserIndex(admin);
  const peer = userIndex.byHandle.get(cleanHandle);
  if (!peer) {
    return NextResponse.json({ ok: true });
  }

  await markInboxRead(user.id, peer.id);
  return NextResponse.json({ ok: true });
}
