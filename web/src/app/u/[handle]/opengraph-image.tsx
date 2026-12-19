import { ImageResponse } from "next/og";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getUserIndex } from "@/lib/userIndexCache";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ProfileOpenGraphImage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const targetHandle = decodeURIComponent(handle)
    .replace(/^@+/, "")
    .toLowerCase();

  let displayName = `@${targetHandle}`;
  let petName = "Classic Fox";
  let streak = 0;

  const admin = createSupabaseAdminClient();
  if (admin) {
    const idx = await getUserIndex(admin).catch(() => null);
    const matched = idx?.byHandle.get(targetHandle);
    if (matched) {
      const meta = (matched.user_metadata ?? {}) as Record<string, unknown>;
      if (typeof meta.display_name === "string" && meta.display_name.trim()) {
        displayName = meta.display_name.trim();
      }
      if (typeof meta.focus_streak === "number") {
        streak = meta.focus_streak;
      }
      const petId =
        typeof meta.active_pet_id === "string" && meta.active_pet_id
          ? meta.active_pet_id
          : "fox";
      const pet = FALLBACK_PET_CATALOG.find((p) => p.id === petId);
      if (pet) petName = pet.name;
    }
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background:
            "linear-gradient(135deg, #090d1a 0%, #151b38 55%, #231429 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              fontSize: 30,
              fontWeight: 800,
              color: "#fb923c",
              letterSpacing: "0.04em",
            }}
          >
            FOXPET AI · COMPANION PROFILE
          </div>
          <div
            style={{
              fontSize: 24,
              fontWeight: 700,
              color: "#fcd34d",
              padding: "10px 22px",
              borderRadius: 999,
              border: "2px solid rgba(251,191,36,0.45)",
              background: "rgba(251,191,36,0.12)",
            }}
          >
            🔥 {streak}-Day Streak
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ fontSize: 68, fontWeight: 900, lineHeight: 1.08 }}>
            {displayName}
          </div>
          <div style={{ fontSize: 34, color: "#cbd5e1" }}>
            @{targetHandle} · Active Companion: {petName}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid rgba(255,255,255,0.12)",
            paddingTop: "28px",
            fontSize: 26,
            color: "#94a3b8",
          }}
        >
          <span>Check compatibility &amp; focus together</span>
          <span style={{ color: "#fb923c", fontWeight: 800 }}>
            foxdesk-ai.vercel.app
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
