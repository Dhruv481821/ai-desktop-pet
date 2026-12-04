import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/adminAuth";
import type { PetRarity } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const VALID_RARITIES = new Set<PetRarity>([
  "free",
  "normal",
  "rare",
  "super_rare",
]);

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { error: NextResponse.json({ error: "Unavailable" }, { status: 503 }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!(await isAuthorizedAdmin(user.email))) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, admin };
}

export async function GET() {
  const ctx = await requireAdmin();
  if ("error" in ctx) return ctx.error;

  const { data, error } = await ctx.admin
    .from("pet_catalog")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ pets: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await requireAdmin();
  if ("error" in ctx) return ctx.error;

  const body = (await request.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    tagline?: string;
    rarity?: PetRarity;
    price_inr?: number;
    preview_image_url?: string | null;
    accent_color?: string;
    is_active?: boolean;
    sort_order?: number;
  };

  const id = (body.id ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-");
  const name = (body.name ?? "").trim();
  const tagline = (body.tagline ?? "").trim();
  const rarity = body.rarity ?? "normal";

  if (!id || !name || !tagline || !VALID_RARITIES.has(rarity)) {
    return NextResponse.json(
      { error: "Valid id, name, tagline, and rarity are required." },
      { status: 400 }
    );
  }

  const priceInr = rarity === "free" ? 0 : Math.max(0, Number(body.price_inr ?? 69));
  const priceUsdCents = rarity === "free" ? 0 : Math.max(99, Math.round(priceInr * 2));
  const previewUrl = body.preview_image_url?.trim() || null;

  const { data, error } = await ctx.admin
    .from("pet_catalog")
    .upsert(
      {
        id,
        name,
        tagline,
        rarity,
        price_inr: priceInr,
        price_usd_cents: priceUsdCents,
        is_free: rarity === "free",
        is_active: body.is_active ?? true,
        accent_color: body.accent_color?.trim() || "#f97316",
        preview_image_url: previewUrl,
        sort_order: Number(body.sort_order ?? 100),
      },
      { onConflict: "id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, pet: data });
}

export async function DELETE(request: Request) {
  const ctx = await requireAdmin();
  if ("error" in ctx) return ctx.error;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const { error } = await ctx.admin.from("pet_catalog").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
