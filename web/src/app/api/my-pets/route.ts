import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/adminAuth";
import { FALLBACK_PET_CATALOG, FREE_STARTER_IDS } from "@/lib/pets";
import {
  createSupabaseServerClient,
  createSupabaseTokenClient,
} from "@/lib/supabase/server";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  const supabase = bearerToken
    ? createSupabaseTokenClient(bearerToken)
    : await createSupabaseServerClient();

  if (!supabase) {
    return NextResponse.json(
      {
        error: "Supabase is not configured yet.",
        unlockedPetIds: [...FREE_STARTER_IDS],
      },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = bearerToken
    ? await supabase.auth.getUser(bearerToken)
    : await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ data: unlockedRows }, { data: subRow }] = await Promise.all([
    supabase
      .from("user_unlocked_pets")
      .select("pet_id, unlock_source, unlocked_at")
      .eq("user_id", user.id),
    supabase
      .from("subscriptions")
      .select("plan, status, current_period_end")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  for (const row of unlockedRows ?? []) {
    unlockedSet.add(row.pet_id);
  }

  const isAdmin = await isAuthorizedAdmin(user.email);
  const hasActiveVip =
    isAdmin ||
    (subRow?.status === "active" &&
      (!subRow.current_period_end ||
        new Date(subRow.current_period_end).getTime() > Date.now()));

  if (hasActiveVip) {
    for (const p of FALLBACK_PET_CATALOG) {
      unlockedSet.add(p.id);
    }
    const { data: allPets } = await supabase
      .from("pet_catalog")
      .select("id")
      .eq("is_active", true);
    for (const p of allPets ?? []) {
      unlockedSet.add(p.id);
    }
  }

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      activePetId:
        typeof user.user_metadata?.active_pet_id === "string"
          ? user.user_metadata.active_pet_id
          : "fox",
    },
    subscription: subRow ?? {
      plan: "free",
      status: "inactive",
      current_period_end: null,
    },
    hasActiveVip,
    unlockedPetIds: Array.from(unlockedSet),
    unlockedDetails: unlockedRows ?? [],
  });
}
