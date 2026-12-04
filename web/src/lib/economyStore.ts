import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const SOCIAL_BUCKET = "social";

export type PetMood = "Happy" | "Focused" | "Hyper" | "Zen" | "Legendary";

export interface DailyQuestsState {
  focus_session: boolean;
  social_connect: boolean;
  streak_checkin: boolean;
  claimed_bonus: boolean;
}

export interface UserEconomy {
  coins: number;
  xp: number;
  level: number;
  totalFocusMinutes: number;
  sessionsCompleted: number;
  mood: PetMood;
  questDate: string;
  quests: DailyQuestsState;
  lastFocusClaimAt?: number;
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function computeLevel(xp: number): number {
  return Math.min(50, Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 40)) + 1));
}

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return (level - 1) * (level - 1) * 40;
}

export function computeMood(level: number, sessionsToday: boolean): PetMood {
  if (level >= 25) return "Legendary";
  if (level >= 15) return "Zen";
  if (level >= 8) return "Hyper";
  if (sessionsToday) return "Focused";
  return "Happy";
}

export function getPetCoinPrice(priceInr: number, rarity: string): number {
  if (priceInr <= 0) return 0;
  if (rarity === "special") return priceInr * 10;
  if (rarity === "super_rare") return priceInr * 8;
  if (rarity === "rare") return priceInr * 6;
  return priceInr * 5;
}

function defaultEconomy(): UserEconomy {
  return {
    coins: 100,
    xp: 0,
    level: 1,
    totalFocusMinutes: 0,
    sessionsCompleted: 0,
    mood: "Happy",
    questDate: todayStr(),
    quests: {
      focus_session: false,
      social_connect: false,
      streak_checkin: false,
      claimed_bonus: false,
    },
  };
}

function normalizeDaily(econ: UserEconomy): UserEconomy {
  const today = todayStr();
  if (econ.questDate === today) return econ;
  return {
    ...econ,
    questDate: today,
    quests: {
      focus_session: false,
      social_connect: false,
      streak_checkin: false,
      claimed_bonus: false,
    },
  };
}

export async function getEconomy(userId: string): Promise<UserEconomy> {
  const admin = createSupabaseAdminClient();
  if (!admin) return defaultEconomy();

  const { data, error } = await admin.storage
    .from(SOCIAL_BUCKET)
    .download(`economy/${userId}.json`);
  if (error || !data) return defaultEconomy();

  try {
    const parsed = JSON.parse(await data.text()) as Partial<UserEconomy>;
    const merged: UserEconomy = {
      ...defaultEconomy(),
      ...parsed,
      quests: {
        ...defaultEconomy().quests,
        ...(parsed.quests ?? {}),
      },
    };
    merged.level = computeLevel(merged.xp);
    return normalizeDaily(merged);
  } catch {
    return defaultEconomy();
  }
}

export async function saveEconomy(
  userId: string,
  econ: UserEconomy
): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  await admin.storage.createBucket(SOCIAL_BUCKET, { public: false }).catch(() => null);
  const buf = Buffer.from(JSON.stringify(econ), "utf-8");
  await admin.storage.from(SOCIAL_BUCKET).upload(`economy/${userId}.json`, buf, {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });
}

export async function recordFocusSession(
  userId: string,
  minutes: number
): Promise<
  | {
      ok: true;
      economy: UserEconomy;
      earnedCoins: number;
      earnedXp: number;
      leveledUp: boolean;
    }
  | { ok: false; error: string }
> {
  const safeMinutes = Math.min(180, Math.max(1, Math.round(minutes)));
  const econ = await getEconomy(userId);
  const now = Date.now();
  const minElapsedMs = Math.max(45_000, safeMinutes * 50_000);
  if (econ.lastFocusClaimAt && now - econ.lastFocusClaimAt < minElapsedMs) {
    const waitSec = Math.ceil((minElapsedMs - (now - econ.lastFocusClaimAt)) / 1000);
    return {
      ok: false,
      error: `Please complete your timer first (${waitSec}s remaining before next claim).`,
    };
  }

  const prevLevel = econ.level;

  // Strict 1 min = 1 FoxCoin
  const baseCoins = safeMinutes;
  const baseXp = safeMinutes * 4;

  const nextXp = econ.xp + baseXp;
  const nextLevel = computeLevel(nextXp);
  const next: UserEconomy = {
    ...econ,
    coins: econ.coins + baseCoins,
    xp: nextXp,
    level: nextLevel,
    totalFocusMinutes: econ.totalFocusMinutes + safeMinutes,
    sessionsCompleted: econ.sessionsCompleted + 1,
    mood: computeMood(nextLevel, true),
    lastFocusClaimAt: now,
    quests: {
      ...econ.quests,
      focus_session: true,
      streak_checkin: true,
    },
  };

  await saveEconomy(userId, next);
  return {
    ok: true,
    economy: next,
    earnedCoins: baseCoins,
    earnedXp: baseXp,
    leveledUp: nextLevel > prevLevel,
  };
}
