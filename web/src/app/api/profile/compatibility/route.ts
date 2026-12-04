import { NextResponse } from "next/server";
import { FREE_STARTER_IDS } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function sanitizeHandle(raw: string, fallbackEmail: string): string {
  const base = (raw || fallbackEmail.split("@")[0] || "foxpetuser")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return base.slice(0, 32) || "foxpetuser";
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
            ? sanitizeHandle(u.user_metadata.username, u.email ?? "")
            : sanitizeHandle(
                typeof u.user_metadata?.display_name === "string"
                  ? u.user_metadata.display_name
                  : "",
                u.email ?? ""
              );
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

    const sharedPets = Array.from(srcPets).filter((p) => tgtPets.has(p));

    const srcApps = (sourceUser.user_metadata?.connected_apps ?? {}) as Record<
      string,
      string
    >;
    const tgtApps = (targetUser.user_metadata?.connected_apps ?? {}) as Record<
      string,
      string
    >;
    const sharedApps = Object.keys(srcApps).filter(
      (k) => Boolean(srcApps[k]) && Boolean(tgtApps[k])
    );

    const srcActive =
      typeof sourceUser.user_metadata?.active_pet_id === "string"
        ? sourceUser.user_metadata.active_pet_id
        : "fox";
    const tgtActive =
      typeof targetUser.user_metadata?.active_pet_id === "string"
        ? targetUser.user_metadata.active_pet_id
        : "fox";

    let score = 48;
    score += Math.min(24, sharedPets.length * 6);
    score += Math.min(18, sharedApps.length * 9);
    if (srcActive === tgtActive) score += 10;
    score = Math.min(99, score);

    const targetName =
      (typeof targetUser.user_metadata?.display_name === "string" &&
        targetUser.user_metadata.display_name) ||
      `@${targetParam}`;

    const vibeLabel =
      score >= 85
        ? "Soulmate Focus Duo ✨"
        : score >= 70
        ? "Great Study & Music Vibe 🔥"
        : "Cool Desk Buddies 🐾";

    return NextResponse.json({
      ok: true,
      score,
      vibeLabel,
      targetName,
      targetHandle: targetParam,
      sharedPetsCount: sharedPets.length,
      sharedApps,
      sameActivePet: srcActive === tgtActive,
      targetActivePet: tgtActive,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not calculate compatibility." },
      { status: 500 }
    );
  }
}
