"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import CartButton from "@/components/CartButton";
import PetPowerControl from "@/components/PetPowerControl";
import {
  controlDesktopPet,
  getDesktopPetStatus,
  pushAuthToDesktopPet,
} from "@/lib/desktopBridge";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Edit3,
  Gift,
  LogOut,
  Mail,
  Maximize2,
  PartyPopper,
  Receipt,
  Save,
  Shield,
  Sparkles,
  Target,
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

interface ProfileClientProps {
  user: {
    id: string;
    email: string;
    createdAt?: string;
    displayName?: string;
    focusGoal?: string;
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

function firePartyConfetti() {
  const colors = [
    "#f97316",
    "#facc15",
    "#34d399",
    "#38bdf8",
    "#a855f7",
    "#ffffff",
  ];
  void confetti({
    particleCount: 110,
    spread: 90,
    origin: { y: 0.55 },
    colors,
  });
  setTimeout(() => {
    void confetti({
      particleCount: 70,
      angle: 60,
      spread: 70,
      origin: { x: 0.05, y: 0.65 },
      colors,
    });
    void confetti({
      particleCount: 70,
      angle: 120,
      spread: 70,
      origin: { x: 0.95, y: 0.65 },
      colors,
    });
  }, 220);
}

export default function ProfileClient({
  user,
  isAdmin,
  vipActive,
  vipPlan,
  initialActivePetId,
  unlockedPetIds: initialUnlocked,
  allPets,
  promoRemaining: initialRemaining,
  promoClaim: initialClaim,
  orders,
}: ProfileClientProps) {
  const router = useRouter();
  const [unlockedIds, setUnlockedIds] = useState<string[]>(initialUnlocked);
  const [activePetId, setActivePetId] = useState<string>(initialActivePetId);
  const [equipBusyId, setEquipBusyId] = useState<string | null>(null);
  const [promoClaim, setPromoClaim] = useState(initialClaim);
  const [promoRemaining, setPromoRemaining] = useState(initialRemaining);
  const [selectedPromoPet, setSelectedPromoPet] = useState("panda");
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [syncTokenCopied, setSyncTokenCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [desktopAutoSynced, setDesktopAutoSynced] = useState(false);
  const [petSize, setPetSize] = useState<"small" | "medium" | "large">("medium");
  const [sizeNotice, setSizeNotice] = useState<string | null>(null);

  // Editable Profile Details
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(
    user.displayName || user.email.split("@")[0] || "FoxPet User"
  );
  const [focusGoal, setFocusGoal] = useState(
    user.focusGoal || "Deep focus coding & daily accountability"
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  const [celebrationPet, setCelebrationPet] = useState<{
    pet: PetCatalogItem;
    claimNumber: number;
  } | null>(null);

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

  const normalPets = allPets.filter((p) => p.rarity === "normal");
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

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          display_name: displayName.trim(),
          focus_goal: focusGoal.trim(),
        },
      });
      if (error) {
        setProfileNotice(error.message);
      } else {
        setEditingProfile(false);
        setProfileNotice("Profile preferences saved ✓");
        setTimeout(() => setProfileNotice(null), 3500);
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  async function handleCopyDesktopToken() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token && navigator.clipboard) {
      await navigator.clipboard.writeText(token);
      setSyncTokenCopied(true);
      setTimeout(() => setSyncTokenCopied(false), 3000);
    }
  }

  async function handleCopyId() {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(user.id);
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

  function handleExportData() {
    const payload = {
      exported_at: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        display_name: displayName,
        focus_goal: focusGoal,
        member_since: user.createdAt ?? null,
        vip_active: vipActive,
        vip_plan: vipPlan,
      },
      active_pet_id: activePetId,
      unlocked_pets: myPets.map((p) => ({
        id: p.id,
        name: p.name,
        rarity: p.rarity,
      })),
      orders,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `foxpet-account-${user.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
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

  async function handleClaimPromo() {
    setClaiming(true);
    setClaimError(null);
    try {
      const res = await fetch("/api/promo/claim-first-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ petId: selectedPromoPet }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setPromoClaim(json.claim);
        setUnlockedIds((prev) => Array.from(new Set([...prev, selectedPromoPet])));
        setPromoRemaining((prev) => Math.max(0, prev - 1));
        const claimedObj =
          allPets.find((p) => p.id === selectedPromoPet) ?? {
            id: selectedPromoPet,
            name: json.petName ?? selectedPromoPet,
            tagline: "Unlocked via First-100 Launch Reward!",
            rarity: "normal",
            price_inr: 69,
            price_usd_cents: 149,
            is_free: false,
            accent_color: "#34d399",
            preview_image_url: json.petImageUrl ?? null,
            sort_order: 10,
          };
        setCelebrationPet({
          pet: claimedObj,
          claimNumber: json.claim.claim_number ?? 1,
        });
        firePartyConfetti();
      } else {
        setClaimError(json.error || "Could not claim reward.");
      }
    } catch {
      setClaimError("Network error while claiming. Please try again.");
    } finally {
      setClaiming(false);
    }
  }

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
            <CartButton />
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
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4">
              <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-500/25 to-indigo-500/20 border border-orange-400/35 flex items-center justify-center shrink-0 overflow-hidden">
                {activePet?.preview_image_url ? (
                  <img
                    src={activePet.preview_image_url}
                    alt={activePet.name}
                    className="w-12 h-12 object-contain"
                  />
                ) : (
                  <User className="w-8 h-8 text-orange-400" />
                )}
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

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400 mt-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                    {user.email}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                    Member since {memberSince}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    ID: {user.id.slice(0, 8)}…
                    {idCopied ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>

                <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-300">
                  <Target className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  <span>
                    <span className="text-slate-400">Focus Goal:</span>{" "}
                    {focusGoal}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditingProfile((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer transition"
              >
                <Edit3 className="w-3.5 h-3.5 text-orange-400" />
                {editingProfile ? "Cancel Edit" : "Edit Profile"}
              </button>
              <button
                type="button"
                onClick={handleExportData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5 text-indigo-400" />
                Export JSON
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
              Control your live Windows companion directly from the browser or
              copy your sync token if needed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <PetPowerControl />
            <button
              type="button"
              onClick={handleCopyDesktopToken}
              className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-indigo-200 text-xs font-semibold cursor-pointer transition"
            >
              {syncTokenCopied
                ? "Copied! Paste in Desktop App ✓"
                : "Copy Desktop Sync Token"}
            </button>
          </div>
        </div>

        {/* First-100 Launch Offer Card */}
        <div className="rounded-3xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-sky-500/10 border border-emerald-400/30 p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-semibold uppercase tracking-wider">
                <Gift className="w-4 h-4" />
                First 100 Users Launch Gift · {promoRemaining}/100 Left
              </div>
              <h2 className="text-lg font-bold text-white mt-1">
                {promoClaim
                  ? `Claimed: ${promoClaim.pet_id} (Launch User #${promoClaim.claim_number})`
                  : "Claim 1 Normal Pet Completely FREE on Your 1st Login!"}
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Pick any Normal rarity pet below — it saves permanently to your
                account so you can select it anytime!
              </p>
            </div>

            {!promoClaim && promoRemaining > 0 && normalPets.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <select
                  value={selectedPromoPet}
                  onChange={(e) => setSelectedPromoPet(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0d1326] border border-white/20 text-xs text-white"
                >
                  {normalPets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Worth ₹{p.price_inr})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleClaimPromo}
                  disabled={claiming}
                  className="px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
                >
                  <PartyPopper className="w-3.5 h-3.5" />
                  {claiming ? "Claiming..." : "Claim Free Pet"}
                </button>
              </div>
            )}
          </div>
          {claimError && (
            <div className="mt-3 p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 font-medium">
              {claimError}
            </div>
          )}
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

      {/* Half-Screen Celebration Reveal Modal */}
      {celebrationPet && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-2xl min-h-[50vh] rounded-3xl bg-gradient-to-b from-[#17203a] to-[#0b1021] border border-amber-400/40 p-8 shadow-2xl relative flex flex-col items-center justify-center text-center">
            <button
              type="button"
              onClick={() => setCelebrationPet(null)}
              className="absolute right-5 top-5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-semibold mb-4">
              <PartyPopper className="w-4 h-4" />
              Launch User #{celebrationPet.claimNumber} · Unlocked Forever!
            </div>

            <div className="relative my-4 flex items-center justify-center">
              <div
                className="absolute w-52 h-52 rounded-full blur-3xl opacity-45 animate-pulse"
                style={{ backgroundColor: celebrationPet.pet.accent_color }}
              />
              {celebrationPet.pet.preview_image_url ? (
                <img
                  src={celebrationPet.pet.preview_image_url}
                  alt={celebrationPet.pet.name}
                  className="relative w-48 h-48 object-contain drop-shadow-[0_20px_35px_rgba(0,0,0,0.8)]"
                />
              ) : (
                <div
                  className="relative w-40 h-40 rounded-3xl border border-white/20 flex flex-col items-center justify-center shadow-2xl"
                  style={{
                    backgroundColor: `${celebrationPet.pet.accent_color}25`,
                  }}
                >
                  <Sparkles
                    className="w-16 h-16"
                    style={{ color: celebrationPet.pet.accent_color }}
                  />
                  <span className="text-[11px] text-slate-300 mt-2">
                    Artwork Coming Soon
                  </span>
                </div>
              )}
            </div>

            <h2 className="text-3xl font-extrabold text-white mt-2">
              {celebrationPet.pet.name}
            </h2>
            <p className="text-sm text-slate-300 mt-2 max-w-md">
              Saved to your FoxPet AI profile! You can select it anytime under{" "}
              <strong>Your Companions</strong>.
            </p>

            <div className="mt-6 flex flex-wrap gap-3 justify-center">
              <button
                type="button"
                onClick={async () => {
                  await handleEquipPet(celebrationPet.pet.id);
                  setCelebrationPet(null);
                }}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-bold text-sm hover:brightness-110 transition cursor-pointer"
              >
                Select as Active Pet Now ✨
              </button>
              <button
                type="button"
                onClick={() => setCelebrationPet(null)}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-medium transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
