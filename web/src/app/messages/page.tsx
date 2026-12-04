import { redirect } from "next/navigation";
import MessagesClient from "@/components/MessagesClient";
import { getFollowData, getInbox, sanitizeHandle } from "@/lib/socialStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getUserIndex, toPublicUserCard } from "@/lib/userIndexCache";

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ with?: string }>;
}) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    redirect("/auth?next=/messages");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/auth?next=/messages");
  }

  const { with: withParam } = await searchParams;
  const initialWithHandle = withParam ? sanitizeHandle(withParam) : null;

  const myHandle = sanitizeHandle(
    typeof user.user_metadata?.username === "string" &&
      user.user_metadata.username.trim()
      ? user.user_metadata.username
      : user.email?.split("@")[0] ?? "foxpetuser"
  );

  const [inbox, followData, userIndex] = await Promise.all([
    getInbox(user.id),
    getFollowData(user.id),
    getUserIndex(admin),
  ]);

  const followerSet = new Set(followData.followers);
  const friendIds = followData.following.filter((id) => followerSet.has(id));

  const initialThreads = inbox.threads
    .map((t) => {
      const peer = userIndex.byId.get(t.peerId);
      if (!peer) return null;
      const card = toPublicUserCard(peer);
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

  return (
    <MessagesClient
      myUserId={user.id}
      myHandle={myHandle}
      initialWithHandle={initialWithHandle}
      initialThreads={initialThreads}
      initialFriendIds={friendIds}
    />
  );
}
