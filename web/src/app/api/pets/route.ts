import { NextResponse } from "next/server";
import { FALLBACK_PET_CATALOG, type PetRarity } from "@/lib/pets";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const VALID_RARITIES = new Set<PetRarity>([
  "free",
  "normal",
  "rare",
  "super_rare",
  "special",
]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rarityParam = searchParams.get("rarity") as PetRarity | null;

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    let query = supabase
      .from("pet_catalog")
      .select(
        "id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sprite_pack_url, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (rarityParam && VALID_RARITIES.has(rarityParam)) {
      query = query.eq("rarity", rarityParam);
    }

    const { data, error } = await query;
    if (!error && data && data.length > 0) {
      const fallbackImgMap = new Map(
        FALLBACK_PET_CATALOG.map((p) => [p.id, p.preview_image_url])
      );
      const enriched = data.map((item) => ({
        ...item,
        preview_image_url:
          fallbackImgMap.get(item.id) || item.preview_image_url || null,
      }));
      const dbIds = new Set(enriched.map((p) => p.id));
      const extra = FALLBACK_PET_CATALOG.filter(
        (p) => !dbIds.has(p.id) && (!rarityParam || p.rarity === rarityParam)
      );
      return NextResponse.json(
        { source: "supabase", pets: [...enriched, ...extra] },
        {
          headers: {
            "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
          },
        }
      );
    }
  }

  const pets =
    rarityParam && VALID_RARITIES.has(rarityParam)
      ? FALLBACK_PET_CATALOG.filter((pet) => pet.rarity === rarityParam)
      : FALLBACK_PET_CATALOG;

  return NextResponse.json(
    { source: "fallback", pets },
    {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    }
  );
}
