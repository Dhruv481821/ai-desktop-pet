import { NextResponse } from "next/server";
import {
  computeLevel,
  getEconomy,
  getPetCoinPrice,
  recordFocusSession,
  saveEconomy,
  xpForLevel,
} from "@/lib/economyStore";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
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

  const econ = await getEconomy(user.id);
  return NextResponse.json({
    ok: true,
    economy: econ,
    currentLevelXp: xpForLevel(econ.level),
    nextLevelXp: xpForLevel(Math.min(50, econ.level + 1)),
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
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "complete_focus" | "unlock_pet" | "claim_quest_bonus";
    minutes?: number;
    petId?: string;
  };

  if (body.action === "complete_focus") {
    const minutes = typeof body.minutes === "number" ? body.minutes : 25;
    const result = await recordFocusSession(user.id, minutes);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 429 });
    }

    // Update daily streak + pet_level + pet_mood in user_metadata
    const meta = { ...(user.user_metadata ?? {}) };
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const lastCheckin =
      typeof meta.last_checkin === "string" ? meta.last_checkin : "";
    let streak = typeof meta.focus_streak === "number" ? meta.focus_streak : 0;

    if (lastCheckin !== today) {
      streak = lastCheckin === yesterday ? streak + 1 : 1;
    }

    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        focus_streak: streak,
        last_checkin: today,
        pet_level: result.economy.level,
        pet_mood: result.economy.mood,
      },
    });

    return NextResponse.json({
      ...result,
      streak,
      currentLevelXp: xpForLevel(result.economy.level),
      nextLevelXp: xpForLevel(Math.min(50, result.economy.level + 1)),
    });
  }

  if (body.action === "unlock_pet") {
    const petId = (body.petId ?? "").trim();
    const pet = FALLBACK_PET_CATALOG.find((p) => p.id === petId);
    if (!pet) {
      return NextResponse.json({ error: "Pet not found." }, { status: 404 });
    }
    const cost = getPetCoinPrice(pet.price_inr, pet.rarity);
    const econ = await getEconomy(user.id);
    if (econ.coins < cost) {
      return NextResponse.json(
        {
          error: `Need ${cost} FoxCoins (you have ${econ.coins}). Complete focus sessions to earn more!`,
        },
        { status: 400 }
      );
    }

    const { error: insertErr } = await admin
      .from("user_unlocked_pets")
      .upsert(
        {
          user_id: user.id,
          pet_id: pet.id,
          unlock_source: "foxcoins",
        },
        { onConflict: "user_id,pet_id" }
      );

    if (insertErr) {
      return NextResponse.json(
        { error: "Could not unlock pet." },
        { status: 500 }
      );
    }

    const nextEcon = {
      ...econ,
      coins: econ.coins - cost,
    };
    await saveEconomy(user.id, nextEcon);

    return NextResponse.json({
      ok: true,
      petId: pet.id,
      cost,
      economy: nextEcon,
    });
  }

  if (body.action === "claim_quest_bonus") {
    const econ = await getEconomy(user.id);
    if (econ.quests.claimed_bonus) {
      return NextResponse.json(
        { error: "Daily bonus already claimed today!" },
        { status: 400 }
      );
    }
    const nextXp = econ.xp + 50;
    const nextEcon = {
      ...econ,
      coins: econ.coins + 50,
      xp: nextXp,
      level: computeLevel(nextXp),
      quests: {
        ...econ.quests,
        streak_checkin: true,
        claimed_bonus: true,
      },
    };
    await saveEconomy(user.id, nextEcon);
    return NextResponse.json({ ok: true, economy: nextEcon });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
