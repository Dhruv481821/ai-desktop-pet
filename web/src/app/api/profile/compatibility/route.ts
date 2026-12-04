import { NextResponse } from "next/server";
import { FALLBACK_PET_CATALOG, FREE_STARTER_IDS } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function sanitizeHandle(raw: string): string {
  const clean = (raw || "foxpetuser")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return clean.slice(0, 32) || "foxpetuser";
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const targetParam = (searchParams.get("target") ?? "")
      .trim()
      .replace(/^@+/, "")
      .toLowerCase();
    const sourceParam = (searchParams.get("source") ?? "")
      .trim()
      .replace(/^@+/, "")
      .toLowerCase();

    if (!targetParam) {
      return NextResponse.json(
        { error: "Enter a @username to check compatibility." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    const supabase = await createSupabaseServerClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Compatibility service unavailable." },
        { status: 503 }
      );
    }

    let meUser = null;
    if (supabase && !sourceParam) {
      const { data } = await supabase.auth.getUser();
      meUser = data.user ?? null;
    }

    const { data: usersRes } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    const allUsers = usersRes?.users ?? [];

    const findByHandle = (handle: string) =>
      allUsers.find((u) => {
        const metaHandle =
          typeof u.user_metadata?.username === "string"
            ? sanitizeHandle(u.user_metadata.username)
            : "";
        return metaHandle === handle;
      });

    const targetUser = findByHandle(targetParam);
    const sourceUser = sourceParam ? findByHandle(sourceParam) : meUser;

    if (!targetUser) {
      return NextResponse.json(
        { error: `No user found with @${targetParam}.` },
        { status: 404 }
      );
    }
    if (!sourceUser) {
      return NextResponse.json(
        { error: "Sign in or enter your @username to compare." },
        { status: 400 }
      );
    }

    const [{ data: srcRows }, { data: tgtRows }] = await Promise.all([
      admin
        .from("user_unlocked_pets")
        .select("pet_id")
        .eq("user_id", sourceUser.id),
      admin
        .from("user_unlocked_pets")
        .select("pet_id")
        .eq("user_id", targetUser.id),
    ]);

    const srcPets = new Set<string>(FREE_STARTER_IDS);
    const tgtPets = new Set<string>(FREE_STARTER_IDS);
    for (const r of srcRows ?? []) if (r.pet_id) srcPets.add(r.pet_id);
    for (const r of tgtRows ?? []) if (r.pet_id) tgtPets.add(r.pet_id);

    const sharedPetIds = Array.from(srcPets).filter((p) => tgtPets.has(p));

    const srcMeta = sourceUser.user_metadata ?? {};
    const tgtMeta = targetUser.user_metadata ?? {};

    const srcActiveId =
      typeof srcMeta.active_pet_id === "string" ? srcMeta.active_pet_id : "fox";
    const tgtActiveId =
      typeof tgtMeta.active_pet_id === "string" ? tgtMeta.active_pet_id : "fox";

    const petById = new Map(FALLBACK_PET_CATALOG.map((p) => [p.id, p]));
    const srcPet = petById.get(srcActiveId) ?? FALLBACK_PET_CATALOG[0];
    const tgtPet = petById.get(tgtActiveId) ?? FALLBACK_PET_CATALOG[0];

    const srcStreak =
      typeof srcMeta.focus_streak === "number" ? srcMeta.focus_streak : 0;
    const tgtStreak =
      typeof tgtMeta.focus_streak === "number" ? tgtMeta.focus_streak : 0;

    let score = 52;
    score += Math.min(26, sharedPetIds.length * 6);
    if (srcActiveId === tgtActiveId) score += 12;
    if (srcStreak > 0 && tgtStreak > 0) score += 9;
    score = Math.min(99, score);

    const sourceHandle =
      typeof srcMeta.username === "string" && srcMeta.username.trim()
        ? sanitizeHandle(srcMeta.username)
        : "you";
    const sourceName =
      (typeof srcMeta.display_name === "string" &&
        srcMeta.display_name.trim()) ||
      `@${sourceHandle}`;
    const targetName =
      (typeof tgtMeta.display_name === "string" &&
        tgtMeta.display_name.trim()) ||
      `@${targetParam}`;

    const vibeLabel =
      score >= 85
        ? "Soulmate Focus Duo ✨"
        : score >= 70
        ? "Great Study & Desk Vibe 🔥"
        : "Cool Desk Buddies 🐾";

    // Recommend a pet the user doesn't own yet (prefer target's active pet or a popular Normal/Rare pet)
    const recommendedPet =
      (!srcPets.has(tgtActiveId) ? petById.get(tgtActiveId) : undefined) ??
      FALLBACK_PET_CATALOG.find((p) => !srcPets.has(p.id) && !p.is_free) ??
      null;

    return NextResponse.json({
      ok: true,
      score,
      vibeLabel,
      sourceName,
      sourceHandle,
      sourceStreak: srcStreak,
      sourcePet: {
        id: srcPet.id,
        name: srcPet.name,
        image: srcPet.preview_image_url,
      },
      targetName,
      targetHandle: targetParam,
      targetStreak: tgtStreak,
      targetPet: {
        id: tgtPet.id,
        name: tgtPet.name,
        image: tgtPet.preview_image_url,
      },
      sharedPets: sharedPetIds.slice(0, 6).map((id) => {
        const p = petById.get(id);
        return {
          id,
          name: p?.name ?? id,
          image: p?.preview_image_url ?? null,
        };
      }),
      sharedPetsCount: sharedPetIds.length,
      sameActivePet: srcActiveId === tgtActiveId,
      recommendedPet: recommendedPet
        ? {
            id: recommendedPet.id,
            name: recommendedPet.name,
            price_inr: recommendedPet.price_inr,
            image: recommendedPet.preview_image_url,
          }
        : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not calculate compatibility." },
      { status: 500 }
    );
  }
}
