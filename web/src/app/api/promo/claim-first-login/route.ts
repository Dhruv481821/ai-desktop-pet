import { NextResponse } from "next/server";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PROMO_LIMIT = 100;

export async function GET() {
  const admin = createSupabaseAdminClient();
  const supabase = await createSupabaseServerClient();

  if (!admin || !supabase) {
    return NextResponse.json({
      limit: PROMO_LIMIT,
      totalClaimed: 0,
      remaining: PROMO_LIMIT,
      userClaim: null,
    });
  }

  const [{ count }, { data: authData }] = await Promise.all([
    admin
      .from("launch_promo_claims")
      .select("user_id", { count: "exact", head: true }),
    supabase.auth.getUser(),
  ]);

  const totalClaimed = count ?? 0;
  let userClaim = null;

  if (authData.user) {
    const { data } = await admin
      .from("launch_promo_claims")
      .select("pet_id, claim_number, claimed_at")
      .eq("user_id", authData.user.id)
      .maybeSingle();
    userClaim = data ?? null;
  }

  return NextResponse.json({
    limit: PROMO_LIMIT,
    totalClaimed,
    remaining: Math.max(0, PROMO_LIMIT - totalClaimed),
    userClaim,
  });
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Server admin key is not configured yet." },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Auth unavailable." }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json(
      { error: "Please sign in first to claim your free Normal pet." },
      { status: 401 }
    );
  }

  const { data: existing } = await admin
    .from("launch_promo_claims")
    .select("pet_id, claim_number, claimed_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      {
        error: `You already claimed your free launch pet (${existing.pet_id}) as user #${existing.claim_number}.`,
        alreadyClaimed: true,
        claim: existing,
      },
      { status: 409 }
    );
  }

  const { count } = await admin
    .from("launch_promo_claims")
    .select("user_id", { count: "exact", head: true });

  if ((count ?? 0) >= PROMO_LIMIT) {
    return NextResponse.json(
      { error: "All 100 launch promo slots have been claimed!" },
      { status: 410 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { petId?: string };
  const requestedPetId = body.petId?.trim() || "panda";

  const { data: dbPet, error: petErr } = await admin
    .from("pet_catalog")
    .select("id, name, rarity, is_active, preview_image_url")
    .eq("id", requestedPetId)
    .maybeSingle();

  if (petErr) {
    return NextResponse.json(
      { error: `Catalog lookup failed: ${petErr.message}` },
      { status: 500 }
    );
  }

  let pet = dbPet;
  if (!pet) {
    const fallback = FALLBACK_PET_CATALOG.find(
      (p) => p.id === requestedPetId && p.rarity === "normal"
    );
    if (fallback) {
      await admin.from("pet_catalog").upsert(
        {
          id: fallback.id,
          name: fallback.name,
          tagline: fallback.tagline,
          rarity: fallback.rarity,
          price_inr: fallback.price_inr,
          price_usd_cents: fallback.price_usd_cents,
          is_free: false,
          is_active: true,
          accent_color: fallback.accent_color,
          preview_image_url: fallback.preview_image_url,
          sort_order: fallback.sort_order,
        },
        { onConflict: "id" }
      );
      pet = {
        id: fallback.id,
        name: fallback.name,
        rarity: fallback.rarity,
        is_active: true,
        preview_image_url: fallback.preview_image_url,
      };
    }
  }

  if (!pet || !pet.is_active || pet.rarity !== "normal") {
    return NextResponse.json(
      { error: "Please select an active Normal rarity pet for the promo." },
      { status: 400 }
    );
  }

  const { data: claimRow, error: claimErr } = await admin
    .from("launch_promo_claims")
    .insert({ user_id: user.id, pet_id: pet.id })
    .select("pet_id, claim_number, claimed_at")
    .single();

  if (claimErr) {
    return NextResponse.json(
      {
        error: `Could not claim reward: ${claimErr.message}. (Make sure migrations_v2.sql has been run in Supabase.)`,
      },
      { status: 500 }
    );
  }

  const { error: unlockErr } = await admin.from("user_unlocked_pets").upsert(
    {
      user_id: user.id,
      pet_id: pet.id,
      unlock_source: "promo",
      payment_ref: `FIRST100_#${claimRow.claim_number}`,
    },
    { onConflict: "user_id,pet_id" }
  );

  if (unlockErr) {
    return NextResponse.json(
      { error: `Claimed promo but failed to unlock pet: ${unlockErr.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    petName: pet.name,
    petImageUrl: pet.preview_image_url ?? null,
    claim: claimRow,
  });
}
