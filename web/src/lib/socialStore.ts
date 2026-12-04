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

async function ensureSocialBucket(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>
) {
  await admin.storage
    .createBucket(SOCIAL_BUCKET, { public: false })
    .catch(() => null);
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
): Promise<void> {
  await ensureSocialBucket(admin);
  const buf = Buffer.from(JSON.stringify(payload), "utf-8");
  await admin.storage
    .from(SOCIAL_BUCKET)
    .upload(path, buf, { contentType: "application/json", upsert: true });
}

export async function getFollowData(userId: string): Promise<FollowData> {
  const admin = createSupabaseAdminClient();
  if (!admin) return { following: [], followers: [] };
  return readJson<FollowData>(admin, `follows/${userId}.json`, {
    following: [],
    followers: [],
  });
}

export async function toggleFollow(
  meId: string,
  targetId: string,
  action: "follow" | "unfollow"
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

export async function appendChatMessage(
  idA: string,
  idB: string,
  msg: ChatMessage
): Promise<ChatMessage[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const existing = await getChatMessages(idA, idB);
  const next = [...existing, msg].slice(-80);
  await writeJson(admin, `chats/${chatPairKey(idA, idB)}.json`, {
    messages: next,
  });
  return next;
}
