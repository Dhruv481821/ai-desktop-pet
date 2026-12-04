import type { User } from "@supabase/supabase-js";
import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sanitizeHandle } from "@/lib/socialStore";

export type PublicUserCard = {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  activePetId: string;
  bio: string;
  streak: number;
};

type UserIndex = {
  users: User[];
  byId: Map<string, User>;
  byHandle: Map<string, User>;
  expiresAt: number;
};

const CACHE_TTL_MS = 30_000;
let cachedIndex: UserIndex | null = null;
let inFlightFetch: Promise<UserIndex> | null = null;

export function invalidateUserCache(): void {
  cachedIndex = null;
}

export async function findUserByHandleFresh(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  handle: string
): Promise<User | null> {
  const clean = sanitizeHandle(handle);
  let index = await getUserIndex(admin);
  let found = index.byHandle.get(clean);
  if (!found && admin) {
    invalidateUserCache();
    index = await getUserIndex(admin);
    found = index.byHandle.get(clean);
  }
  return found ?? null;
}

export function extractUserHandle(u: User): string {
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const raw =
    typeof meta.username === "string" && meta.username
      ? meta.username
      : typeof u.email === "string"
        ? u.email.split("@")[0] ?? "user"
        : "user";
  return sanitizeHandle(raw);
}

export function toPublicUserCard(u: User): PublicUserCard {
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const handle = extractUserHandle(u);
  const name =
    typeof meta.display_name === "string" && meta.display_name.trim()
      ? meta.display_name.trim()
      : handle;
  const avatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url
      ? meta.avatar_url
      : null;
  const activePetId =
    typeof meta.active_pet_id === "string" && meta.active_pet_id
      ? meta.active_pet_id
      : "fox";
  const bio = typeof meta.bio === "string" ? meta.bio.slice(0, 120) : "";
  const streak =
    typeof meta.focus_streak_days === "number" ? meta.focus_streak_days : 0;

  return { id: u.id, handle, name, avatarUrl, activePetId, bio, streak };
}

export async function getUserIndex(
  admin: ReturnType<typeof createSupabaseAdminClient>
): Promise<UserIndex> {
  if (!admin) {
    return {
      users: [],
      byId: new Map(),
      byHandle: new Map(),
      expiresAt: 0,
    };
  }
  if (cachedIndex && Date.now() < cachedIndex.expiresAt) {
    return cachedIndex;
  }
  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async () => {
    try {
      const allUsers: User[] = [];
      let page = 1;
      const perPage = 500;
      while (page <= 5) {
        const { data } = await admin.auth.admin.listUsers({ page, perPage });
        const batch = data?.users ?? [];
        allUsers.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
      }

      const byId = new Map<string, User>();
      const byHandle = new Map<string, User>();
      for (const u of allUsers) {
        byId.set(u.id, u);
        const h = extractUserHandle(u);
        if (h && !byHandle.has(h)) {
          byHandle.set(h, u);
        }
      }

      const next: UserIndex = {
        users: allUsers,
        byId,
        byHandle,
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
      cachedIndex = next;
      return next;
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

export async function searchPublicUsers(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  query: string,
  excludeUserId?: string,
  limit = 12
): Promise<PublicUserCard[]> {
  const index = await getUserIndex(admin);
  const q = query.trim().toLowerCase().replace(/^@+/, "");
  const results: PublicUserCard[] = [];

  for (const u of index.users) {
    if (excludeUserId && u.id === excludeUserId) continue;
    const card = toPublicUserCard(u);
    if (!q) {
      results.push(card);
    } else if (
      card.handle.includes(q) ||
      card.name.toLowerCase().includes(q)
    ) {
      results.push(card);
    }
    if (results.length >= limit) break;
  }
  return results;
}
