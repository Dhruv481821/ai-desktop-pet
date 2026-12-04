import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const SOCIAL_BUCKET = "social";

export interface FollowData {
  following: string[]; // user IDs
  followers: string[]; // user IDs
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderHandle: string;
  text: string;
  createdAt: string;
}

export function sanitizeHandle(raw: string): string {
  const clean = (raw || "foxpetuser")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return clean.slice(0, 32) || "foxpetuser";
}

let bucketEnsured = false;

async function ensureSocialBucket(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>
) {
  if (bucketEnsured) return;
  await admin.storage
    .createBucket(SOCIAL_BUCKET, { public: false })
    .catch(() => null);
  bucketEnsured = true;
}

async function readJson<T>(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  path: string,
  fallback: T
): Promise<T> {
  const { data, error } = await admin.storage.from(SOCIAL_BUCKET).download(path);
  if (error || !data) return fallback;
  try {
    const txt = await data.text();
    return JSON.parse(txt) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  path: string,
  payload: unknown
): Promise<boolean> {
  await ensureSocialBucket(admin);
  const buf = Buffer.from(JSON.stringify(payload), "utf-8");
  const { error } = await admin.storage
    .from(SOCIAL_BUCKET)
    .upload(path, buf, {
      contentType: "application/json",
      cacheControl: "0",
      upsert: true,
    });
  return !error;
}

export async function getFollowData(userId: string): Promise<FollowData> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { following: [], followers: [] };
  return readJson<FollowData>(admin, `follows/${userId}.json`, {
    following: [],
    followers: [],
  });
}

export interface NotificationItem {
  id: string;
  type: "follow" | "message";
  actorId: string;
  actorHandle: string;
  actorName: string;
  actorAvatarUrl: string | null;
  text: string;
  createdAt: string;
  read: boolean;
}

export async function getNotifications(
  userId: string
): Promise<NotificationItem[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const data = await readJson<{ items: NotificationItem[] }>(
    admin,
    `notifications/${userId}.json`,
    { items: [] }
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function addNotification(
  userId: string,
  item: NotificationItem
): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const existing = await getNotifications(userId);
  // Deduplicate rapid follow/unfollow spam from same actor within 1 minute
  const filtered = existing.filter(
    (n) => !(n.type === "follow" && n.actorId === item.actorId)
  );
  const next = [item, ...filtered].slice(0, 50);
  await writeJson(admin, `notifications/${userId}.json`, { items: next });
}

export async function markNotificationsRead(userId: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  const existing = await getNotifications(userId);
  let changed = false;
  const next = existing.map((n) => {
    if (!n.read) {
      changed = true;
      return { ...n, read: true };
    }
    return n;
  });
  if (changed) {
    await writeJson(admin, `notifications/${userId}.json`, { items: next });
  }
}

export async function toggleFollow(
  meId: string,
  targetId: string,
  action: "follow" | "unfollow" | "remove_follower"
): Promise<FollowData> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { following: [], followers: [] };

  const [meData, targetData] = await Promise.all([
    getFollowData(meId),
    getFollowData(targetId),
  ]);

  if (action === "follow") {
    if (!meData.following.includes(targetId)) meData.following.push(targetId);
    if (!targetData.followers.includes(meId)) targetData.followers.push(meId);
  } else if (action === "remove_follower") {
    meData.followers = meData.followers.filter((id) => id !== targetId);
    targetData.following = targetData.following.filter((id) => id !== meId);
  } else {
    meData.following = meData.following.filter((id) => id !== targetId);
    targetData.followers = targetData.followers.filter((id) => id !== meId);
  }

  await Promise.all([
    writeJson(admin, `follows/${meId}.json`, meData),
    writeJson(admin, `follows/${targetId}.json`, targetData),
  ]);

  return meData;
}

export function chatPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}__${idB}` : `${idB}__${idA}`;
}

export async function getChatMessages(
  idA: string,
  idB: string
): Promise<ChatMessage[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const data = await readJson<{ messages: ChatMessage[] }>(
    admin,
    `chats/${chatPairKey(idA, idB)}.json`,
    { messages: [] }
  );
  return Array.isArray(data.messages) ? data.messages.slice(-80) : [];
}

export interface InboxThread {
  peerId: string;
  lastMessage: string;
  lastSenderId: string;
  updatedAt: string;
  unreadCount: number;
}

export interface InboxData {
  threads: InboxThread[];
}

export async function getInbox(userId: string): Promise<InboxData> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { threads: [] };
  const data = await readJson<InboxData>(admin, `inbox/${userId}.json`, {
    threads: [],
  });
  return {
    threads: Array.isArray(data.threads) ? data.threads : [],
  };
}

export async function markInboxRead(
  userId: string,
  peerId: string
): Promise<InboxData> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { threads: [] };
  const inbox = await getInbox(userId);
  let changed = false;
  const threads = inbox.threads.map((t) => {
    if (t.peerId === peerId && t.unreadCount > 0) {
      changed = true;
      return { ...t, unreadCount: 0 };
    }
    return t;
  });
  if (changed) {
    await writeJson(admin, `inbox/${userId}.json`, { threads });
  }
  return { threads };
}

function upsertInboxThread(
  threads: InboxThread[],
  peerId: string,
  lastMessage: string,
  lastSenderId: string,
  updatedAt: string,
  incrementUnread: boolean
): InboxThread[] {
  const existing = threads.find((t) => t.peerId === peerId);
  const updated: InboxThread = {
    peerId,
    lastMessage,
    lastSenderId,
    updatedAt,
    unreadCount: incrementUnread ? (existing?.unreadCount ?? 0) + 1 : 0,
  };
  return [updated, ...threads.filter((t) => t.peerId !== peerId)].slice(0, 100);
}

export async function appendChatMessage(
  idA: string,
  idB: string,
  msg: ChatMessage
): Promise<ChatMessage[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  const recipientId = msg.senderId === idA ? idB : idA;
  const [existing, senderInbox, recipientInbox] = await Promise.all([
    getChatMessages(idA, idB),
    getInbox(msg.senderId),
    getInbox(recipientId),
  ]);

  const next = [...existing, msg].slice(-80);
  const nextSenderThreads = upsertInboxThread(
    senderInbox.threads,
    recipientId,
    msg.text,
    msg.senderId,
    msg.createdAt,
    false
  );
  const nextRecipientThreads = upsertInboxThread(
    recipientInbox.threads,
    msg.senderId,
    msg.text,
    msg.senderId,
    msg.createdAt,
    true
  );

  await Promise.all([
    writeJson(admin, `chats/${chatPairKey(idA, idB)}.json`, {
      messages: next,
    }),
    writeJson(admin, `inbox/${msg.senderId}.json`, {
      threads: nextSenderThreads,
    }),
    writeJson(admin, `inbox/${recipientId}.json`, {
      threads: nextRecipientThreads,
    }),
  ]);

  return next;
}

export async function getBlockedIds(userId: string): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const data = await readJson<{ blocked: string[] }>(
    admin,
    `blocked/${userId}.json`,
    { blocked: [] }
  );
  return Array.isArray(data.blocked) ? data.blocked : [];
}

export async function toggleBlockUser(
  meId: string,
  targetId: string,
  action: "block" | "unblock"
): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const current = await getBlockedIds(meId);
  const next =
    action === "block"
      ? Array.from(new Set([...current, targetId]))
      : current.filter((id) => id !== targetId);

  await writeJson(admin, `blocked/${meId}.json`, { blocked: next });

  if (action === "block") {
    // Also remove follow connections when blocking
    await Promise.all([
      toggleFollow(meId, targetId, "unfollow"),
      toggleFollow(meId, targetId, "remove_follower"),
    ]);
  }
  return next;
}
