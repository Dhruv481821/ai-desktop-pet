"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CompatibilityWidget from "@/components/CompatibilityWidget";
import ImageCropModal from "@/components/ImageCropModal";
import PetPowerControl from "@/components/PetPowerControl";
import { pushAuthToDesktopPet } from "@/lib/desktopBridge";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Edit3,
  LogOut,
  Save,
  Share2,
  Shield,
  Sparkles,
  Target,
  User,
  X,
} from "lucide-react";
import { RARITY_META, type PetCatalogItem } from "@/lib/pets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ProfileClientProps {
  user: {
    id: string;
    email: string;
    createdAt?: string;
    displayName?: string;
    username?: string;
    bio?: string;
    avatarUrl?: string;
    focusGoal?: string;
    connectedApps?: Record<string, string>;
    favoriteSongs?: unknown[];
    highlightImages?: Record<string, string>;
  };
  isAdmin: boolean;
  vipActive: boolean;
  vipPlan: string;
  initialActivePetId: string;
  unlockedPetIds: string[];
  allPets: PetCatalogItem[];
  promoRemaining: number;
  promoClaim: { pet_id: string; claim_number: number } | null;
  orders: unknown[];
}

function toAutoHandle(displayName: string): string {
  const raw = (displayName || "foxpetuser")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return raw.slice(0, 32) || "foxpetuser";
}

export default function ProfileClient({
  user,
  isAdmin,
  vipActive,
  vipPlan,
  initialActivePetId,
  unlockedPetIds: initialUnlocked,
  allPets,
}: ProfileClientProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [unlockedIds] = useState<string[]>(initialUnlocked);
  const [activePetId, setActivePetId] = useState<string>(initialActivePetId);
  const [equipBusyId, setEquipBusyId] = useState<string | null>(null);
  const [idCopied, setIdCopied] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [desktopAutoSynced, setDesktopAutoSynced] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);

  // Editable Profile Details (never expose or fallback to email!)
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(
    user.displayName?.trim() || "FoxPet User"
  );
  const [username, setUsername] = useState(() =>
    user.username?.trim()
      ? toAutoHandle(user.username)
      : toAutoHandle(user.displayName?.trim() || "foxpetuser")
  );
  const [bio, setBio] = useState(user.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? "");
  const [focusGoal, setFocusGoal] = useState(
    user.focusGoal || "Deep focus coding & daily accountability"
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      const token = data.session?.access_token;
      if (token) {
        pushAuthToDesktopPet({
          accessToken: token,
          email: user.email,
          activePetId: initialActivePetId,
        }).then((ok) => {
          if (ok) setDesktopAutoSynced(true);
        });
      }
    });
  }, [initialActivePetId, user.email]);

  const unlockedSet = useMemo(() => new Set(unlockedIds), [unlockedIds]);
  const myPets = useMemo(
    () => allPets.filter((p) => unlockedSet.has(p.id) || vipActive),
    [allPets, unlockedSet, vipActive]
  );
  const activePet = useMemo(
    () => allPets.find((p) => p.id === activePetId) ?? myPets[0] ?? null,
    [allPets, activePetId, myPets]
  );

  function handleAvatarFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropFile(file);
    e.target.value = "";
  }

  async function handleCroppedConfirm(croppedDataUrl: string) {
    setCropFile(null);
    setAvatarUrl(croppedDataUrl);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          bio,
          focusGoal,
          avatarUrl: croppedDataUrl,
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        if (typeof json.avatarUrl === "string") {
          setAvatarUrl(json.avatarUrl);
        }
        setProfileNotice({ type: "ok", text: "Profile photo updated ✓" });
        setTimeout(() => setProfileNotice(null), 3000);
      } else {
        setProfileNotice({
          type: "err",
          text: json.error || "Could not save photo.",
        });
      }
    } catch {
      setProfileNotice({ type: "err", text: "Network error saving photo." });
    }
  }

  async function handleRemoveAvatar() {
    setAvatarUrl("");
    await fetch("/api/profile/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, bio, focusGoal, avatarUrl: "" }),
    });
    setProfileNotice({ type: "ok", text: "Profile photo removed." });
    setTimeout(() => setProfileNotice(null), 2500);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          bio,
          focusGoal,
          avatarUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setProfileNotice({
          type: "err",
          text: json.error || "Could not update profile.",
        });
      } else {
        setDisplayName(json.displayName);
        setUsername(json.username);
        setEditingProfile(false);
        setProfileNotice({
          type: "ok",
          text: `Profile saved! Your handle is @${json.username} ✓`,
        });
        setTimeout(() => setProfileNotice(null), 3500);
      }
    } catch {
      setProfileNotice({
        type: "err",
        text: "Network error while saving profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCopyShareUrl() {
    const shareUrl = `${window.location.origin}/u/${encodeURIComponent(username)}`;
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 3000);
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  async function handleCopyId() {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(`@${username}`);
      setIdCopied(true);
      setTimeout(() => setIdCopied(false), 2500);
    }
  }

  async function handleEquipPet(petId: string) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setEquipBusyId(petId);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { active_pet_id: petId },
      });
      if (!error) {
        setActivePetId(petId);
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) {
          const ok = await pushAuthToDesktopPet({
            accessToken: data.session.access_token,
            email: user.email,
            activePetId: petId,
          });
          if (ok) setDesktopAutoSynced(true);
        }
      }
    } finally {
      setEquipBusyId(null);
    }
  }

  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/u/${encodeURIComponent(username)}`
      : `https://foxdesk-ai.vercel.app/u/${encodeURIComponent(username)}`;

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 px-4 sm:px-6 py-8 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.14),_transparent_55%)]">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white px-3 py-2 rounded-xl bg-white/5 border border-white/10 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to FoxPet AI
          </Link>
          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition"
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Dashboard
              </Link>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Clean Instagram-style Left-to-Right Profile Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col sm:flex-row items-start gap-6 sm:gap-10">
            {/* LEFT: Circular Profile Photo */}
            <div className="relative shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleAvatarFilePick}
                className="hidden"
              />
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full p-[3px] bg-gradient-to-tr from-orange-500 via-amber-400 to-indigo-500 shadow-lg">
                <div className="w-full h-full rounded-full bg-[#090d1a] flex items-center justify-center overflow-hidden">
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
                      className="w-20 h-20 object-contain"
                    />
                  ) : (
                    <User className="w-12 h-12 text-orange-400" />
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload & Crop Profile Photo"
                className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-orange-500 hover:bg-orange-400 text-slate-950 flex items-center justify-center shadow-md cursor-pointer transition border-2 border-[#11172a]"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            {/* RIGHT: @username, Stats, Display Name, Bio, Focus Goal */}
            <div className="flex-1 min-w-0 w-full">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="text-lg sm:text-xl font-bold font-mono text-white hover:text-orange-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  @{username}
                  {idCopied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                {vipActive && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    {vipPlan}
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-6 text-sm">
                <div>
                  <span className="font-bold text-white">{myPets.length}</span>{" "}
                  <span className="text-slate-400">companions</span>
                </div>
                <div>
                  <span className="font-bold text-white">
                    {activePet?.name ?? activePetId}
                  </span>{" "}
                  <span className="text-slate-400">active</span>
                </div>
              </div>

              <div className="mt-3 space-y-1">
                <div className="text-sm font-bold text-white">
                  {displayName}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                  {bio || (
                    <span className="text-slate-500 italic">
                      No bio yet — click Edit Profile to set your name &amp; bio.
                    </span>
                  )}
                </p>
                <div className="pt-1 flex items-center gap-1.5 text-xs text-orange-300">
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  <span>{focusGoal}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 2-button row: Edit Profile | Share Profile */}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setEditingProfile((prev) => !prev)}
              className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Edit3 className="w-4 h-4 text-orange-400" />
              {editingProfile ? "Close Editor" : "Edit Profile"}
            </button>
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Share2 className="w-4 h-4 text-orange-400" />
              Share Profile
            </button>
          </div>

          {profileNotice && (
            <div
              className={`mt-4 px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                profileNotice.type === "err"
                  ? "bg-rose-500/15 border-rose-400/35 text-rose-200"
                  : "bg-emerald-500/15 border-emerald-400/35 text-emerald-200"
              }`}
            >
              {profileNotice.text}
            </div>
          )}

          {/* Edit Profile Form */}
          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Profile Name{" "}
                  <span className="text-slate-400 font-normal">
                    (auto-sets unique @{toAutoHandle(displayName)})
                  </span>
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  minLength={2}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-sm text-white focus:outline-none focus:border-orange-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Daily Focus Goal
                </label>
                <input
                  type="text"
                  value={focusGoal}
                  onChange={(e) => setFocusGoal(e.target.value)}
                  maxLength={100}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-sm text-white focus:outline-none focus:border-orange-400"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Bio
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={240}
                  rows={2}
                  placeholder="Tell people what you build, study, or focus on..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-sm text-white focus:outline-none focus:border-orange-400 resize-none"
                />
              </div>

              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5 text-orange-400" />
                    Change &amp; Crop Photo
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveAvatar()}
                      className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-medium text-rose-200 cursor-pointer"
                    >
                      Remove Photo
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 text-xs font-bold hover:brightness-110 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingProfile ? "Checking & Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 3 Clean KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-[#11172a] border border-white/10 p-5">
            <div className="text-xs text-slate-400 font-medium">
              Companions Owned
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-white">
                {myPets.length}
              </span>
              <span className="text-xs text-slate-400">
                / {allPets.length} total
              </span>
            </div>
            <div className="mt-2 text-[11px] text-emerald-300">
              {vipActive ? "All Pets Unlocked via VIP" : "Saved permanently"}
            </div>
          </div>

          <div className="rounded-2xl bg-[#11172a] border border-white/10 p-5">
            <div className="text-xs text-slate-400 font-medium">
              Active Companion
            </div>
            <div className="mt-2 text-lg font-bold text-white truncate">
              {activePet?.name ?? activePetId}
            </div>
            <div className="mt-2 text-[11px] text-orange-300">
              Currently running on desktop
            </div>
          </div>

          <div className="rounded-2xl bg-[#11172a] border border-white/10 p-5">
            <div className="text-xs text-slate-400 font-medium">
              Membership Tier
            </div>
            <div className="mt-2 text-lg font-bold text-white flex items-center gap-1.5">
              {vipActive ? (
                <>
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span className="capitalize">{vipPlan}</span>
                </>
              ) : (
                "Starter Plan"
              )}
            </div>
            <div className="mt-2 text-[11px] text-slate-400">
              {vipActive ? (
                "VIP Pass Active"
              ) : (
                <Link href="/#store" className="text-orange-400 hover:underline">
                  Upgrade to VIP All-Access →
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Vibe & Companion Compatibility Checker */}
        <CompatibilityWidget />

        {/* Desktop Companion Power & Auto-Sync Panel */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white">
                Desktop App Connection
              </h2>
              {desktopAutoSynced ? (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-300 font-medium">
                  ● Auto-Connected
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[11px] text-slate-400">
                  Launch desktop app to auto-sync
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Control your live Windows companion directly from the browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PetPowerControl />
          </div>
        </div>

        {/* Unlocked Pets — Click to Select Active Companion */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-bold text-white">Your Companions</h2>
              <p className="text-xs text-slate-400">
                Choose any unlocked pet below as your Active Companion.
              </p>
            </div>
            <Link
              href="/#store"
              className="text-xs text-orange-400 hover:text-orange-300 font-medium"
            >
              Browse Pet Store →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {myPets.map((pet) => {
              const meta = RARITY_META[pet.rarity];
              const isEquipped = activePetId === pet.id;
              return (
                <div
                  key={pet.id}
                  className={`rounded-2xl bg-[#0d1326] border p-4 flex flex-col justify-between gap-3 transition ${
                    isEquipped
                      ? "border-orange-400/60 shadow-lg shadow-orange-500/10"
                      : "border-white/10 hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center shrink-0">
                      {pet.preview_image_url ? (
                        <img
                          src={pet.preview_image_url}
                          alt={pet.name}
                          className="w-10 h-10 object-contain"
                        />
                      ) : (
                        <Sparkles
                          className="w-5 h-5"
                          style={{ color: pet.accent_color }}
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {pet.name}
                      </div>
                      <span
                        className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleEquipPet(pet.id)}
                    disabled={isEquipped || equipBusyId === pet.id}
                    className={`w-full py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      isEquipped
                        ? "bg-orange-500/20 text-orange-300 border border-orange-400/40 cursor-default"
                        : "bg-white/10 hover:bg-white/15 text-white border border-white/10"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isEquipped
                      ? "Active Companion ✓"
                      : equipBusyId === pet.id
                      ? "Selecting..."
                      : "Select This Pet"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Circular Photo Crop Modal */}
      {cropFile && (
        <ImageCropModal
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={(dataUrl) => void handleCroppedConfirm(dataUrl)}
        />
      )}

      {/* Share Profile Modal */}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#11172a] border border-white/15 p-6 shadow-2xl relative space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShareModalOpen(false)}
              className="absolute right-4 top-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-orange-500/20 border border-orange-400/40 flex items-center justify-center shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-6 h-6 text-orange-400" />
                )}
              </div>
              <div>
                <div className="text-sm font-bold text-white">{displayName}</div>
                <div className="text-xs font-mono text-orange-300">
                  @{username}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#090d1a] border border-white/10 px-3 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-slate-300 truncate">
                {publicUrl}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyShareUrl()}
                className="px-3 py-1.5 rounded-lg bg-orange-500 text-slate-950 text-xs font-bold shrink-0 cursor-pointer"
              >
                {shareCopied ? "Copied ✓" : "Copy"}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Check out my FoxPet AI companion profile (@${username}): ${publicUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 text-xs font-semibold text-center"
              >
                WhatsApp
              </a>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                  `Meet my AI desktop companion on FoxPet AI (@${username})!`
                )}&url=${encodeURIComponent(publicUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-300 text-xs font-semibold text-center"
              >
                Share on X
              </a>
              <Link
                href={`/u/${encodeURIComponent(username)}`}
                className="py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold text-center"
              >
                Preview
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
