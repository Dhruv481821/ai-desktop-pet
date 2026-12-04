import { NextResponse } from "next/server";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { invalidateUserCache } from "@/lib/userIndexCache";

export const dynamic = "force-dynamic";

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

  const body = (await req.json().catch(() => ({}))) as { petId?: string };
  const petId = (body.petId ?? "").trim();
  const validPet = FALLBACK_PET_CATALOG.find((p) => p.id === petId);
  if (!validPet) {
    return NextResponse.json({ error: "Invalid pet." }, { status: 400 });
  }

  const meta = { ...(user.user_metadata ?? {}) };
  const { error: updateErr } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...meta,
      active_pet_id: validPet.id,
    },
  });

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 400 });
  }

  invalidateUserCache();
  await supabase.auth.refreshSession().catch(() => null);

  return NextResponse.json({ ok: true, activePetId: validPet.id });
}
