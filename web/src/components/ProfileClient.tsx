"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PetPowerControl from "@/components/PetPowerControl";
import {
  controlDesktopPet,
  getDesktopPetStatus,
  pushAuthToDesktopPet,
} from "@/lib/desktopBridge";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Disc3,
  Edit3,
  ExternalLink,
  Link2,
  LogOut,
  Maximize2,
  Music,
  Plus,
  Receipt,
  Save,
  Share2,
  Shield,
  Sparkles,
  Target,
  Trash2,
  Tv,
  User,
  X,
} from "lucide-react";
import { RARITY_META, type PetCatalogItem } from "@/lib/pets";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface OrderRow {
  id: string;
  item_type: string;
  pet_id: string | null;
  amount_paise: number;
  status: string;
  created_at: string;
}

export interface ConnectedApps {
  spotify?: string;
  youtube?: string;
  github?: string;
  discord?: string;
}

export interface FavoriteSong {
  id: string;
  title: string;
  artist: string;
  url?: string;
}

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
    connectedApps?: ConnectedApps;
    favoriteSongs?: FavoriteSong[];
  };
  isAdmin: boolean;
  vipActive: boolean;
  vipPlan: string;
  initialActivePetId: string;
  unlockedPetIds: string[];
  allPets: PetCatalogItem[];
  promoRemaining: number;
  promoClaim: { pet_id: string; claim_number: number } | null;
  orders: OrderRow[];
}

function toAutoHandle(displayName: string, fallbackEmail: string): string {
  const raw = (displayName || fallbackEmail.split("@")[0] || "foxpetuser")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "");
  return raw.slice(0, 32) || "foxpetuser";
}

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not available."));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function toSafeHttpUrl(val: string, prefix: string): string {
  const trimmed = val.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${prefix}${encodeURIComponent(trimmed.replace(/^@+/, ""))}`;
}

export default function ProfileClient({
  user,
  isAdmin,
  vipActive,
  vipPlan,
  initialActivePetId,
  unlockedPetIds: initialUnlocked,
  allPets,
  orders,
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
  const [petSize, setPetSize] = useState<"small" | "medium" | "large">("medium");
  const [sizeNotice, setSizeNotice] = useState<string | null>(null);

  // Editable Profile Details
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(
    user.displayName || user.email.split("@")[0] || "FoxPet User"
  );
  const [username, setUsername] = useState(() =>
    user.username
      ? toAutoHandle(user.username, user.email)
      : toAutoHandle(user.displayName ?? "", user.email)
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

  // Connected Favorite Apps (Highlights row)
  const [connectedApps, setConnectedApps] = useState<ConnectedApps>(
    user.connectedApps ?? {}
  );
  const [activeHighlightApp, setActiveHighlightApp] = useState<
    keyof ConnectedApps | null
  >(null);
  const [appInput, setAppInput] = useState("");
  const [appSaving, setAppSaving] = useState(false);

  // Favorite Spotify Songs (shown when Spotify is connected)
  const [favoriteSongs, setFavoriteSongs] = useState<FavoriteSong[]>(
    user.favoriteSongs ?? []
  );
  const [songTitle, setSongTitle] = useState("");
  const [songArtist, setSongArtist] = useState("");
  const [songUrl, setSongUrl] = useState("");
  const [songSaving, setSongSaving] = useState(false);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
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
    }
    getDesktopPetStatus().then((st) => {
      if (st?.size === "small" || st?.size === "medium" || st?.size === "large") {
        setPetSize(st.size);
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
  const totalSpentInr = useMemo(
    () =>
      orders
        .filter((o) => o.status === "paid" || o.status === "captured")
        .reduce((sum, o) => sum + Math.round((o.amount_paise || 0) / 100), 0),
    [orders]
  );
  const connectedCount = useMemo(
    () => Object.values(connectedApps).filter(Boolean).length,
    [connectedApps]
  );
  const memberSince = useMemo(() => {
    if (!user.createdAt) return "Recently joined";
    const d = new Date(user.createdAt);
    if (Number.isNaN(d.getTime())) return "Recently joined";
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }, [user.createdAt]);

  async function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setAvatarUrl(dataUrl);
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          bio,
          focusGoal,
          avatarUrl: dataUrl,
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setProfileNotice({ type: "ok", text: "Profile photo updated ✓" });
        setTimeout(() => setProfileNotice(null), 3000);
      } else {
        setProfileNotice({
          type: "err",
          text: json.error || "Could not save photo.",
        });
      }
    } catch {
      setProfileNotice({
        type: "err",
        text: "Could not process that image file.",
      });
    } finally {
      e.target.value = "";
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

  async function handleSaveAppConnection(
    appKey: keyof ConnectedApps,
    value: string
  ) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setAppSaving(true);
    try {
      const nextApps: ConnectedApps = { ...connectedApps };
      const cleaned = value.trim();
      if (cleaned) {
        nextApps[appKey] = cleaned;
      } else {
        delete nextApps[appKey];
      }
      const { error } = await supabase.auth.updateUser({
        data: { connected_apps: nextApps },
      });
      if (!error) {
        setConnectedApps(nextApps);
        setActiveHighlightApp(null);
        setAppInput("");
        setProfileNotice({
          type: "ok",
          text: cleaned
            ? `${appKey.charAt(0).toUpperCase() + appKey.slice(1)} connected ✓`
            : `${appKey.charAt(0).toUpperCase() + appKey.slice(1)} disconnected`,
        });
        setTimeout(() => setProfileNotice(null), 3000);
      }
    } finally {
      setAppSaving(false);
    }
  }

  async function handleAddSong(e: React.FormEvent) {
    e.preventDefault();
    if (!songTitle.trim() || !songArtist.trim()) return;
    const safeLink = songUrl.trim();
    if (safeLink && !/^https?:\/\//i.test(safeLink)) {
      setProfileNotice({
        type: "err",
        text: "Song link must start with https://",
      });
      return;
    }
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setSongSaving(true);
    try {
      const nextSongs: FavoriteSong[] = [
        ...favoriteSongs,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: songTitle.trim(),
          artist: songArtist.trim(),
          url: safeLink || undefined,
        },
      ];
      const { error } = await supabase.auth.updateUser({
        data: { favorite_songs: nextSongs },
      });
      if (!error) {
        setFavoriteSongs(nextSongs);
        setSongTitle("");
        setSongArtist("");
        setSongUrl("");
      }
    } finally {
      setSongSaving(false);
    }
  }

  async function handleRemoveSong(songId: string) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const nextSongs = favoriteSongs.filter((s) => s.id !== songId);
    const { error } = await supabase.auth.updateUser({
      data: { favorite_songs: nextSongs },
    });
    if (!error) {
      setFavoriteSongs(nextSongs);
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

  async function handleResizeDesktop(sz: "small" | "medium" | "large") {
    setPetSize(sz);
    const ok = await controlDesktopPet("set_size", { size: sz });
    setSizeNotice(
      ok
        ? `Live pet resized to ${sz.toUpperCase()} ✓`
        : "Launch your Desktop Pet to apply live resize"
    );
    setTimeout(() => setSizeNotice(null), 3000);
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

  const appDefs: {
    key: keyof ConnectedApps;
    label: string;
    placeholder: string;
    urlPrefix: string;
    ringClass: string;
    icon: typeof Music;
  }[] = [
    {
      key: "spotify",
      label: "Spotify",
      placeholder: "Spotify username or profile URL",
      urlPrefix: "https://open.spotify.com/user/",
      ringClass: "from-emerald-400 to-teal-500 text-emerald-300",
      icon: Disc3,
    },
    {
      key: "youtube",
      label: "YouTube",
      placeholder: "@channel or YouTube URL",
      urlPrefix: "https://youtube.com/@",
      ringClass: "from-rose-400 to-red-500 text-rose-300",
      icon: Tv,
    },
    {
      key: "github",
      label: "GitHub",
      placeholder: "GitHub username or URL",
      urlPrefix: "https://github.com/",
      ringClass: "from-slate-300 to-slate-500 text-slate-200",
      icon: Link2,
    },
    {
      key: "discord",
      label: "Discord",
      placeholder: "Discord handle (e.g. dhruv#1234)",
      urlPrefix: "https://discord.com/users/",
      ringClass: "from-indigo-400 to-violet-500 text-indigo-300",
      icon: Sparkles,
    },
  ];

  const isSpotifyConnected = Boolean(connectedApps.spotify);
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

        {/* Instagram-style Left-to-Right Profile Header Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 sm:p-8 shadow-xl">
          <div className="flex flex-col sm:flex-row items-start gap-6 sm:gap-10">
            {/* LEFT: Circular Profile Photo */}
            <div className="relative shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarSelect}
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
                title="Upload Profile Photo"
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
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Verified
                </span>
                {vipActive ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    {vipPlan}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-slate-300 text-[11px] font-medium">
                    Free Starter
                  </span>
                )}
                {isAdmin && (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 text-[11px] font-semibold">
                    ADMIN
                  </span>
                )}
              </div>

              {/* Instagram-style inline stats */}
              <div className="mt-3 flex flex-wrap items-center gap-6 text-sm">
                <div>
                  <span className="font-bold text-white">{myPets.length}</span>{" "}
                  <span className="text-slate-400">companions</span>
                </div>
                <div>
                  <span className="font-bold text-white">{connectedCount}</span>{" "}
                  <span className="text-slate-400">connected apps</span>
                </div>
                <div>
                  <span className="font-bold text-white">
                    {favoriteSongs.length}
                  </span>{" "}
                  <span className="text-slate-400">songs</span>
                </div>
              </div>

              {/* Display Name + Bio + Focus Goal */}
              <div className="mt-3 space-y-1">
                <div className="text-sm font-bold text-white">
                  {displayName}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                  {bio || (
                    <span className="text-slate-500 italic">
                      No bio yet — click Edit Profile to add your bio.
                    </span>
                  )}
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 text-orange-300">
                    <Target className="w-3.5 h-3.5" />
                    {focusGoal}
                  </span>
                  <span>· Member since {memberSince}</span>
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

          {/* Edit Profile Panel (NO manual @ input — auto-generated universally unique @username!) */}
          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Profile Name{" "}
                  <span className="text-slate-400 font-normal">
                    (auto-sets unique @{toAutoHandle(displayName, user.email)})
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
                  placeholder="Tell people what you build, study, or listen to while working..."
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
                    Change Photo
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

          {/* Instagram-style Circular Highlights Row for Connected Apps */}
          <div className="mt-7 pt-6 border-t border-white/10">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                App Highlights
              </span>
              <span className="text-[11px] text-slate-400">
                Tap any circle to connect or edit
              </span>
            </div>

            <div className="flex items-center gap-5 overflow-x-auto pb-2">
              {appDefs.map((app) => {
                const Icon = app.icon;
                const val = connectedApps[app.key] ?? "";
                const isConnected = Boolean(val);
                return (
                  <button
                    key={app.key}
                    type="button"
                    onClick={() => {
                      setActiveHighlightApp(app.key);
                      setAppInput(val);
                    }}
                    className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
                  >
                    <div
                      className={`w-16 h-16 rounded-full p-[2.5px] transition ${
                        isConnected
                          ? `bg-gradient-to-tr ${app.ringClass}`
                          : "bg-white/15 group-hover:bg-white/30"
                      }`}
                    >
                      <div className="w-full h-full rounded-full bg-[#0d1326] flex items-center justify-center relative">
                        <Icon
                          className={`w-6 h-6 ${
                            isConnected ? "" : "text-slate-400"
                          }`}
                        />
                        {isConnected && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center border-2 border-[#11172a]">
                            <Check className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-slate-200 max-w-[72px] truncate">
                      {app.label}
                    </span>
                  </button>
                );
              })}

              {/* + New Highlight Shortcut */}
              <button
                type="button"
                onClick={() => {
                  const firstUnconnected =
                    appDefs.find((a) => !connectedApps[a.key]) ?? appDefs[0];
                  setActiveHighlightApp(firstUnconnected.key);
                  setAppInput(connectedApps[firstUnconnected.key] ?? "");
                }}
                className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
              >
                <div className="w-16 h-16 rounded-full border-2 border-dashed border-white/20 group-hover:border-orange-400/60 flex items-center justify-center bg-white/[0.02] transition">
                  <Plus className="w-6 h-6 text-slate-400 group-hover:text-orange-400" />
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Add App
                </span>
              </button>
            </div>

            {/* Inline App Connection Drawer */}
            {activeHighlightApp && (
              <div className="mt-4 rounded-2xl bg-[#0d1326] border border-white/15 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <div className="text-xs font-bold text-white mb-1.5 capitalize">
                    Connect {activeHighlightApp}
                  </div>
                  <input
                    type="text"
                    value={appInput}
                    onChange={(e) => setAppInput(e.target.value)}
                    placeholder={
                      appDefs.find((a) => a.key === activeHighlightApp)
                        ?.placeholder
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0 sm:pt-5">
                  <button
                    type="button"
                    disabled={appSaving}
                    onClick={() =>
                      void handleSaveAppConnection(activeHighlightApp, appInput)
                    }
                    className="px-4 py-2 rounded-xl bg-orange-500 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Save
                  </button>
                  {connectedApps[activeHighlightApp] && (
                    <>
                      <a
                        href={toSafeHttpUrl(
                          connectedApps[activeHighlightApp]!,
                          appDefs.find((a) => a.key === activeHighlightApp)
                            ?.urlPrefix ?? "https://"
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-white/10 text-white text-xs inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                      <button
                        type="button"
                        disabled={appSaving}
                        onClick={() =>
                          void handleSaveAppConnection(activeHighlightApp, "")
                        }
                        className="px-3 py-2 rounded-xl bg-rose-500/15 text-rose-200 text-xs cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveHighlightApp(null)}
                    className="p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Unlocked when Spotify is Connected: Favorite Songs */}
            {isSpotifyConnected && (
              <div className="mt-5 pt-5 border-t border-white/10 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
                      <Music className="w-4 h-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-white">
                        Favorite Spotify Songs
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Showcase your focus playlist tracks on your profile.
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-emerald-300 font-medium">
                    Spotify Connected ✓
                  </span>
                </div>

                <form
                  onSubmit={handleAddSong}
                  className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1.2fr_auto] gap-2.5"
                >
                  <input
                    type="text"
                    value={songTitle}
                    onChange={(e) => setSongTitle(e.target.value)}
                    placeholder="Song title"
                    required
                    className="px-3 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="text"
                    value={songArtist}
                    onChange={(e) => setSongArtist(e.target.value)}
                    placeholder="Artist name"
                    required
                    className="px-3 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <input
                    type="url"
                    value={songUrl}
                    onChange={(e) => setSongUrl(e.target.value)}
                    placeholder="Spotify track link (optional)"
                    className="px-3 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={songSaving}
                    className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Song
                  </button>
                </form>

                {favoriteSongs.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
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
                        <div className="flex items-center gap-1.5 shrink-0">
                          {song.url && (
                            <a
                              href={song.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveSong(song.id)}
                            className="p-1.5 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 4 KPI Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
            <div className="text-xs text-slate-400 font-medium flex items-center justify-between">
              <span>Active Companion</span>
              <Maximize2 className="w-3.5 h-3.5 text-indigo-400" />
            </div>
            <div className="mt-2 text-lg font-bold text-white truncate">
              {activePet?.name ?? activePetId}
            </div>
            <div className="mt-2.5 flex items-center gap-1">
              {(
                [
                  { id: "small", label: "S" },
                  { id: "medium", label: "M" },
                  { id: "large", label: "L" },
                ] as const
              ).map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => void handleResizeDesktop(sz.id)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer transition ${
                    petSize === sz.id
                      ? "bg-indigo-500 text-white"
                      : "bg-white/5 text-slate-400 hover:text-white"
                  }`}
                >
                  {sz.label}
                </button>
              ))}
              <span className="text-[10px] text-slate-400 ml-1">Size</span>
            </div>
            {sizeNotice && (
              <div className="mt-1.5 text-[10px] text-indigo-300">
                {sizeNotice}
              </div>
            )}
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
                "Free Starter"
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

          <div className="rounded-2xl bg-[#11172a] border border-white/10 p-5">
            <div className="text-xs text-slate-400 font-medium flex items-center justify-between">
              <span>Billing Summary</span>
              <Receipt className="w-3.5 h-3.5 text-orange-400" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-white">
              ₹{totalSpentInr}
            </div>
            <div className="mt-2 text-[11px] text-slate-400">
              {orders.length} {orders.length === 1 ? "order" : "orders"} on
              account
            </div>
          </div>
        </div>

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

        {/* Billing & Order History */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-white">
              Billing & Order History
            </h2>
            <span className="text-xs text-slate-400">
              {orders.length} total
            </span>
          </div>
          {orders.length === 0 ? (
            <p className="text-xs text-slate-400">
              No purchases yet. Visit the{" "}
              <Link href="/#store" className="text-orange-400 underline">
                Pet Store
              </Link>{" "}
              to unlock Normal, Rare, or Super Rare companions.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2.5 pr-4">Item</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-4 text-white font-medium">
                        {o.pet_id ?? o.item_type}
                      </td>
                      <td className="py-2.5 pr-4">
                        ₹{Math.round(o.amount_paise / 100)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                            o.status === "paid" || o.status === "captured"
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
                              : "bg-white/10 text-slate-300"
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-400">
                        {new Date(o.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Improved Share Profile Modal */}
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
