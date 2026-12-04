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
  AtSign,
  Calendar,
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
  Mail,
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

function sanitizeHandle(raw: string, fallbackEmail: string): string {
  const base = (raw || fallbackEmail.split("@")[0] || "foxpet_user")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "");
  return base || "foxpet_user";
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

function toSafeUrl(val: string, prefix: string): string {
  const trimmed = val.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${prefix}${trimmed.replace(/^@+/, "")}`;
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
    sanitizeHandle(user.username ?? "", user.email)
  );
  const [bio, setBio] = useState(user.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? "");
  const [focusGoal, setFocusGoal] = useState(
    user.focusGoal || "Deep focus coding & daily accountability"
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // Connected Favorite Apps
  const [connectedApps, setConnectedApps] = useState<ConnectedApps>(
    user.connectedApps ?? {}
  );
  const [editingAppKey, setEditingAppKey] = useState<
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
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        const { error } = await supabase.auth.updateUser({
          data: { avatar_url: dataUrl },
        });
        if (!error) {
          setProfileNotice("Profile photo updated ✓");
          setTimeout(() => setProfileNotice(null), 3000);
        }
      }
    } catch {
      setProfileNotice("Could not process that image file.");
    } finally {
      e.target.value = "";
    }
  }

  async function handleRemoveAvatar() {
    setAvatarUrl("");
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.updateUser({ data: { avatar_url: "" } });
      setProfileNotice("Profile photo removed.");
      setTimeout(() => setProfileNotice(null), 2500);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const cleanHandle = sanitizeHandle(username, user.email);
    setUsername(cleanHandle);
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          display_name: displayName.trim(),
          username: cleanHandle,
          bio: bio.trim(),
          focus_goal: focusGoal.trim(),
          avatar_url: avatarUrl,
        },
      });
      if (error) {
        setProfileNotice(error.message);
      } else {
        setEditingProfile(false);
        setProfileNotice("Profile updated ✓");
        setTimeout(() => setProfileNotice(null), 3500);
      }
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
        setEditingAppKey(null);
        setAppInput("");
        setProfileNotice(
          cleaned
            ? `${appKey.charAt(0).toUpperCase() + appKey.slice(1)} connected ✓`
            : `${appKey.charAt(0).toUpperCase() + appKey.slice(1)} disconnected`
        );
        setTimeout(() => setProfileNotice(null), 3000);
      }
    } finally {
      setAppSaving(false);
    }
  }

  async function handleAddSong(e: React.FormEvent) {
    e.preventDefault();
    if (!songTitle.trim() || !songArtist.trim()) return;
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
          url: songUrl.trim() || undefined,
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

  async function handleShareProfile() {
    const cleanHandle = sanitizeHandle(username, user.email);
    const shareUrl = `${window.location.origin}/u/${encodeURIComponent(cleanHandle)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${displayName} (@${cleanHandle}) — FoxPet AI`,
          text:
            bio ||
            `Check out @${cleanHandle}'s FoxPet AI companion profile!`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy if user cancels share dialog
      }
    }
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
    accent: string;
    icon: typeof Music;
  }[] = [
    {
      key: "spotify",
      label: "Spotify",
      placeholder: "Spotify username or profile URL",
      urlPrefix: "https://open.spotify.com/user/",
      accent: "text-emerald-400 border-emerald-400/30 bg-emerald-500/10",
      icon: Disc3,
    },
    {
      key: "youtube",
      label: "YouTube",
      placeholder: "@channel or YouTube URL",
      urlPrefix: "https://youtube.com/@",
      accent: "text-rose-400 border-rose-400/30 bg-rose-500/10",
      icon: Tv,
    },
    {
      key: "github",
      label: "GitHub",
      placeholder: "GitHub username or URL",
      urlPrefix: "https://github.com/",
      accent: "text-slate-200 border-white/20 bg-white/5",
      icon: Link2,
    },
    {
      key: "discord",
      label: "Discord",
      placeholder: "Discord handle (e.g. dhruv#1234)",
      urlPrefix: "https://discord.com/users/",
      accent: "text-indigo-300 border-indigo-400/30 bg-indigo-500/10",
      icon: Sparkles,
    },
  ];

  const isSpotifyConnected = Boolean(connectedApps.spotify);

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 px-4 sm:px-6 py-8 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.14),_transparent_55%)]">
      <div className="max-w-6xl mx-auto space-y-6">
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

        {/* Hero Account Identity & Profile Editor Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 sm:p-7 shadow-xl">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="flex items-start gap-4 sm:gap-5">
              {/* Profile Photo Uploadable Avatar */}
              <div className="relative shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-orange-500/25 to-indigo-500/20 border border-orange-400/35 flex items-center justify-center overflow-hidden shadow-lg">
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
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload Profile Photo"
                  className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-orange-500 hover:bg-orange-400 text-slate-950 flex items-center justify-center shadow-md cursor-pointer transition border-2 border-[#11172a]"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-extrabold text-white truncate">
                    {displayName}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1">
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

                {/* @handle ID */}
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-orange-300 hover:text-orange-200 cursor-pointer"
                  >
                    <span>@{username}</span>
                    {idCopied ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-70" />
                    )}
                  </button>
                </div>

                {/* Bio */}
                <p className="mt-2 text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                  {bio || (
                    <span className="text-slate-500 italic">
                      No bio yet — click Edit Profile to introduce yourself.
                    </span>
                  )}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400 mt-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    {user.email}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    Member since {memberSince}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-300">
                    <Target className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                    <span>{focusGoal}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Edit & Share Profile Actions */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditingProfile((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer transition"
              >
                <Edit3 className="w-3.5 h-3.5 text-orange-400" />
                {editingProfile ? "Cancel Edit" : "Edit Profile"}
              </button>
              <button
                type="button"
                onClick={() => void handleShareProfile()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 text-xs font-bold hover:brightness-110 cursor-pointer transition shadow-lg shadow-orange-500/20"
              >
                {shareCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Profile Link Copied ✓
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    Share Profile
                  </>
                )}
              </button>
            </div>
          </div>

          {profileNotice && (
            <div className="mt-4 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 font-medium">
              {profileNotice}
            </div>
          )}

          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-sm text-white focus:outline-none focus:border-orange-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Profile ID (@handle)
                </label>
                <div className="relative flex items-center">
                  <AtSign className="w-4 h-4 text-orange-400 absolute left-3" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) =>
                      setUsername(
                        e.target.value.replace(/^@+/, "").toLowerCase()
                      )
                    }
                    maxLength={32}
                    required
                    placeholder="yourhandle"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-orange-400"
                  />
                </div>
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

              <div className="flex flex-col justify-end">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Profile Photo
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5 text-orange-400" />
                    Choose Photo
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveAvatar()}
                      className="px-3 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-medium text-rose-200 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 text-xs font-bold hover:brightness-110 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingProfile ? "Saving..." : "Save Profile Changes"}
                </button>
              </div>
            </form>
          )}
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

        {/* Connect Favorite Apps + Spotify Favorite Songs */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-white">Connected Apps</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Link your favorite apps like Spotify &amp; YouTube to showcase on
              your profile.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {appDefs.map((app) => {
              const Icon = app.icon;
              const currentVal = connectedApps[app.key] ?? "";
              const isEditingThis = editingAppKey === app.key;
              return (
                <div
                  key={app.key}
                  className="rounded-2xl bg-[#0d1326] border border-white/10 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center ${app.accent}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {app.label}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[130px]">
                          {currentVal ? currentVal : "Not connected"}
                        </div>
                      </div>
                    </div>
                    {currentVal && (
                      <a
                        href={toSafeUrl(currentVal, app.urlPrefix)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-slate-400 hover:text-white"
                        title={`Open ${app.label}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  {isEditingThis ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={appInput}
                        onChange={(e) => setAppInput(e.target.value)}
                        placeholder={app.placeholder}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-orange-400"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={appSaving}
                          onClick={() =>
                            void handleSaveAppConnection(app.key, appInput)
                          }
                          className="flex-1 py-1.5 rounded-lg bg-orange-500 text-slate-950 text-[11px] font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAppKey(null);
                            setAppInput("");
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-300 text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAppKey(app.key);
                          setAppInput(currentVal);
                        }}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                          currentVal
                            ? "bg-white/5 hover:bg-white/10 border-white/15 text-slate-200"
                            : "bg-orange-500/15 hover:bg-orange-500/25 border-orange-400/30 text-orange-300"
                        }`}
                      >
                        {currentVal ? "Edit" : `Connect ${app.label}`}
                      </button>
                      {currentVal && (
                        <button
                          type="button"
                          disabled={appSaving}
                          onClick={() =>
                            void handleSaveAppConnection(app.key, "")
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-rose-300 text-[11px] cursor-pointer"
                        >
                          Disconnect
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Unlocked when Spotify is Connected: Favorite Songs */}
          {isSpotifyConnected && (
            <div className="pt-5 border-t border-white/10 space-y-4">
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
                      Add tracks you listen to during deep focus sessions.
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
                  placeholder="Song title (e.g. Lofi Beats)"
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

              {favoriteSongs.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No favorite songs added yet — add your first Spotify track
                  above!
                </p>
              ) : (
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
                            title="Play on Spotify"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRemoveSong(song.id)}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          title="Remove song"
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
    </div>
  );
}
