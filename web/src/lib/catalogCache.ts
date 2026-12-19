import { FALLBACK_PET_CATALOG, type PetCatalogItem } from "@/lib/pets";
import { createSupabaseServerClient } from "@/lib/supabase/server";

let cachedCatalog: { data: PetCatalogItem[]; expiresAt: number } | null = null;

/**
 * Loads the active pet catalog with a 5-minute in-memory cache
 * to avoid repeated Supabase roundtrips on every page render.
 */
export async function loadPetCatalogCached(): Promise<PetCatalogItem[]> {
  if (cachedCatalog && Date.now() < cachedCatalog.expiresAt) {
    return cachedCatalog.data;
  }
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return FALLBACK_PET_CATALOG;

    const { data, error } = await supabase
      .from("pet_catalog")
      .select(
        "id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sprite_pack_url, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return FALLBACK_PET_CATALOG;
    }

    const fallbackImgMap = new Map(
      FALLBACK_PET_CATALOG.map((p) => [p.id, p.preview_image_url])
    );
    const dbPets = (data as PetCatalogItem[]).map((item) => ({
      ...item,
      preview_image_url:
        fallbackImgMap.get(item.id) || item.preview_image_url || null,
    }));
    const dbIds = new Set(dbPets.map((p) => p.id));
    const extraLocal = FALLBACK_PET_CATALOG.filter((p) => !dbIds.has(p.id));
    const merged = [...dbPets, ...extraLocal];
    cachedCatalog = { data: merged, expiresAt: Date.now() + 300_000 };
    return merged;
  } catch {
    return FALLBACK_PET_CATALOG;
  }
}
