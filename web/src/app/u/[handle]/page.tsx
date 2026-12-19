import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CompatibilityWidget from "@/components/CompatibilityWidget";
import PublicProfileActions from "@/components/PublicProfileActions";
import { getFollowData } from "@/lib/socialStore";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getUserIndex } from "@/lib/userIndexCache";
import {
  ArrowLeft,
  ExternalLink,
  Link2,
  Music,
  Sparkles,
  Target,
  User,
} from "lucide-react";
import {
  FALLBACK_PET_CATALOG,
  FREE_STARTER_IDS,
  RARITY_META,
  type PetCatalogItem,
} from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function sanitizeHandle(raw: string): string {
  const clean = (raw || "foxpetuser")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return clean.slice(0, 32) || "foxpetuser";
}

const BANNER_CLASSES: Record<string, string> = {
  sunset: "from-orange-500/35 via-amber-500/20 to-indigo-600/35",
  midnight: "from-indigo-600/40 via-violet-600/25 to-sky-500/30",
  emerald: "from-emerald-500/35 via-teal-500/20 to-cyan-500/30",
  rose: "from-pink-500/35 via-rose-500/20 to-purple-600/35",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  const cleanHandle = decodeURIComponent(handle).replace(/^@+/, "");
  const title = `@${cleanHandle} on FoxPet AI`;
  const description = `Check out @${cleanHandle}'s 3D focus companion, daily streak & compatibility on FoxPet AI!`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
      url: `https://foxdesk-ai.vercel.app/u/@${cleanHandle}`,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const targetHandle = decodeURIComponent(handle)
    .replace(/^@+/, "")
    .toLowerCase();

  const admin = createSupabaseAdminClient();
  if (!admin) {
    notFound();
  }

  const supabase = await createSupabaseServerClient();
  const [viewerRes, userIndex] = await Promise.all([
    supabase
      ? supabase.auth.getUser()
      : Promise.resolve({ data: { user: null } }),
    getUserIndex(admin),
  ]);
  const viewerUser = viewerRes.data.user ?? null;
  const matchedUser = userIndex.byHandle.get(targetHandle);

  if (!matchedUser) {
    notFound();
  }

  const [{ data: unlockedRows }, { data: catalogRows }, viewerFollowData] =
    await Promise.all([
      admin
        .from("user_unlocked_pets")
        .select("pet_id")
        .eq("user_id", matchedUser.id),
      admin
        .from("pet_catalog")
        .select(
          "id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sort_order"
        )
        .eq("is_active", true),
      viewerUser ? getFollowData(viewerUser.id) : Promise.resolve(null),
    ]);

  const initialIsFollowing = Boolean(
    viewerFollowData?.following.includes(matchedUser.id)
  );
  const initialIsFollower = Boolean(
    viewerFollowData?.followers.includes(matchedUser.id)
  );

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  for (const r of unlockedRows ?? []) {
    if (r.pet_id) unlockedSet.add(r.pet_id);
  }

  const fallbackImgMap = new Map(
    FALLBACK_PET_CATALOG.map((p) => [p.id, p.preview_image_url])
  );
  const allPets = (
    (catalogRows as PetCatalogItem[] | null) ?? FALLBACK_PET_CATALOG
  ).map((p) => ({
    ...p,
    preview_image_url: p.preview_image_url ?? fallbackImgMap.get(p.id) ?? null,
  }));

  const myPets = allPets.filter((p) => unlockedSet.has(p.id));
  const meta = matchedUser.user_metadata ?? {};
  const activePetId =
    typeof meta.active_pet_id === "string" ? meta.active_pet_id : "fox";
  const activePet = myPets.find((p) => p.id === activePetId) ?? myPets[0];

  const displayName =
    (typeof meta.display_name === "string" && meta.display_name.trim()) ||
    "FoxPet User";
  const pronouns = typeof meta.pronouns === "string" ? meta.pronouns : "";
  const gender = typeof meta.gender === "string" ? meta.gender : "";
  const bio = typeof meta.bio === "string" ? meta.bio : "";
  const avatarUrl = typeof meta.avatar_url === "string" ? meta.avatar_url : "";
  const focusGoal = typeof meta.focus_goal === "string" ? meta.focus_goal : "";
  const links = Array.isArray(meta.links)
    ? (meta.links as { label: string; url: string }[])
    : [];
  const bannerTheme =
    typeof meta.banner_theme === "string" && BANNER_CLASSES[meta.banner_theme]
      ? meta.banner_theme
      : "sunset";
  const bannerMusic =
    meta.banner_music && typeof meta.banner_music === "object"
      ? (meta.banner_music as { title?: string; artist?: string; url?: string })
      : {};

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 px-4 py-10 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white px-3 py-2 rounded-xl bg-white/5 border border-white/10 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            FoxPet AI Home
          </Link>
          <span className="text-xs text-slate-400">Public Companion Profile</span>
        </div>

        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 sm:p-8 space-y-6 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-start gap-5">
              <div className="w-24 h-24 rounded-full p-[3px] bg-gradient-to-tr from-orange-500 to-indigo-500 shrink-0 shadow-xl">
                <div className="w-full h-full rounded-full bg-[#090d1a] flex items-center justify-center overflow-hidden">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-9 h-9 text-slate-300" />
                  )}
                </div>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl font-extrabold text-white">
                    {displayName}
                  </h1>
                  {pronouns && (
                    <span className="text-xs text-slate-400">{pronouns}</span>
                  )}
                  {gender && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300">
                      {gender}
                    </span>
                  )}
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 font-semibold">
                    Lv. {typeof meta.pet_level === "number" ? meta.pet_level : 1} ·{" "}
                    {typeof meta.pet_mood === "string" ? meta.pet_mood : "Happy"}
                  </span>
                </div>
                <div className="text-xs font-mono font-semibold text-orange-300 mt-0.5">
                  @{targetHandle}
                </div>
                <div className="mt-3">
                  <PublicProfileActions
                    targetHandle={targetHandle}
                    initialIsFollowing={initialIsFollowing}
                    initialIsFollower={initialIsFollower}
                    isOwnProfile={viewerUser?.id === matchedUser.id}
                    isSignedIn={Boolean(viewerUser)}
                  />
                </div>
                {bio && (
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed max-w-2xl">
                    {bio}
                  </p>
                )}
                {focusGoal && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-orange-300">
                    <Target className="w-3.5 h-3.5" />
                    {focusGoal}
                  </div>
                )}
                {links.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {links.map((lk, idx) => (
                      <a
                        key={`${lk.url}-${idx}`}
                        href={lk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-sky-300"
                      >
                        <Link2 className="w-3 h-3" />
                        {lk.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 space-y-3">
              <h2 className="text-sm font-bold text-white">
                Companions ({myPets.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {myPets.map((pet) => (
                  <div
                    key={pet.id}
                    className={`rounded-2xl bg-[#0d1326] border p-3 text-center ${
                      pet.id === activePetId
                        ? "border-orange-400/60"
                        : "border-white/10"
                    }`}
                  >
                    <div className="h-16 flex items-center justify-center">
                      {pet.preview_image_url ? (
                        <img
                          src={pet.preview_image_url}
                          alt={pet.name}
                          className="w-14 h-14 object-contain"
                        />
                      ) : (
                        <Sparkles
                          className="w-6 h-6"
                          style={{ color: pet.accent_color }}
                        />
                      )}
                    </div>
                    <div className="text-xs font-semibold text-white mt-1 truncate">
                      {pet.name}
                    </div>
                    <span
                      className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full border ${
                        RARITY_META[pet.rarity].badgeClass
                      }`}
                    >
                      {pet.id === activePetId
                        ? "● Active"
                        : RARITY_META[pet.rarity].label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
        </div>

        <CompatibilityWidget defaultTargetHandle={targetHandle} showSourceInput />
      </div>
    </div>
  );
}
