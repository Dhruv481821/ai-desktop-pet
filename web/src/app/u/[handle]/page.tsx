import Link from "next/link";
import { notFound } from "next/navigation";
import CompatibilityWidget from "@/components/CompatibilityWidget";
import {
  ArrowLeft,
  Disc3,
  ExternalLink,
  Music,
  Sparkles,
  Target,
  Tv,
  User,
} from "lucide-react";
import {
  FALLBACK_PET_CATALOG,
  FREE_STARTER_IDS,
  RARITY_META,
  type PetCatalogItem,
} from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function sanitizeHandle(raw: string, fallbackEmail: string): string {
  const base = (raw || fallbackEmail.split("@")[0] || "foxpet_user")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "");
  return base || "foxpet_user";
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

  const { data: usersRes } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });

  const matchedUser = (usersRes?.users ?? []).find((u) => {
    const metaHandle =
      typeof u.user_metadata?.username === "string"
        ? sanitizeHandle(u.user_metadata.username, u.email ?? "")
        : sanitizeHandle("", u.email ?? "");
    return metaHandle === targetHandle;
  });

  if (!matchedUser) {
    notFound();
  }

  const [{ data: unlockedRows }, { data: catalogRows }] = await Promise.all([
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
  ]);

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
  const activePetId =
    typeof matchedUser.user_metadata?.active_pet_id === "string"
      ? matchedUser.user_metadata.active_pet_id
      : "fox";
  const activePet = myPets.find((p) => p.id === activePetId) ?? myPets[0];

  const displayName =
    (typeof matchedUser.user_metadata?.display_name === "string" &&
      matchedUser.user_metadata.display_name) ||
    matchedUser.email?.split("@")[0] ||
    "FoxPet User";
  const bio =
    typeof matchedUser.user_metadata?.bio === "string"
      ? matchedUser.user_metadata.bio
      : "";
  const avatarUrl =
    typeof matchedUser.user_metadata?.avatar_url === "string"
      ? matchedUser.user_metadata.avatar_url
      : "";
  const focusGoal =
    typeof matchedUser.user_metadata?.focus_goal === "string"
      ? matchedUser.user_metadata.focus_goal
      : "";
  const connectedApps = (matchedUser.user_metadata?.connected_apps ?? {}) as {
    spotify?: string;
    youtube?: string;
    github?: string;
    discord?: string;
  };
  const favoriteSongs = Array.isArray(matchedUser.user_metadata?.favorite_songs)
    ? (matchedUser.user_metadata.favorite_songs as {
        id: string;
        title: string;
        artist: string;
        url?: string;
      }[])
    : [];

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

        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-orange-500/25 to-indigo-500/20 border border-orange-400/35 flex items-center justify-center overflow-hidden shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : activePet?.preview_image_url ? (
                <img
                  src={activePet.preview_image_url}
                  alt={activePet.name}
                  className="w-14 h-14 object-contain"
                />
              ) : (
                <User className="w-9 h-9 text-orange-400" />
              )}
            </div>

            <div>
              <h1 className="text-2xl font-extrabold text-white">
                {displayName}
              </h1>
              <div className="text-xs font-mono font-semibold text-orange-300 mt-0.5">
                @{targetHandle}
              </div>
              {bio && (
                <p className="text-sm text-slate-300 mt-2 leading-relaxed max-w-2xl">
                  {bio}
                </p>
              )}
              {focusGoal && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <Target className="w-3.5 h-3.5 text-orange-400" />
                  {focusGoal}
                </div>
              )}
            </div>
          </div>

          {(connectedApps.spotify ||
            connectedApps.youtube ||
            connectedApps.github ||
            connectedApps.discord) && (
            <div className="pt-4 border-t border-white/10 flex flex-wrap gap-2.5">
              {connectedApps.spotify && (
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5">
                  <Disc3 className="w-3.5 h-3.5" />
                  Spotify: {connectedApps.spotify}
                </span>
              )}
              {connectedApps.youtube && (
                <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-300 text-xs font-medium inline-flex items-center gap-1.5">
                  <Tv className="w-3.5 h-3.5" />
                  YouTube: {connectedApps.youtube}
                </span>
              )}
              {connectedApps.github && (
                <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-slate-200 text-xs font-medium">
                  GitHub: {connectedApps.github}
                </span>
              )}
              {connectedApps.discord && (
                <span className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-xs font-medium">
                  Discord: {connectedApps.discord}
                </span>
              )}
            </div>
          )}

          {connectedApps.spotify && favoriteSongs.length > 0 && (
            <div className="pt-4 border-t border-white/10 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Music className="w-4 h-4 text-emerald-400" />
                Favorite Focus Songs
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {favoriteSongs.map((song) => (
                  <div
                    key={song.id}
                    className="rounded-xl bg-[#0d1326] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {song.title}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {song.artist}
                      </div>
                    </div>
                    {song.url && (
                      <a
                        href={song.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-300"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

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
