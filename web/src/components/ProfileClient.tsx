"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import PetPowerControl from "@/components/PetPowerControl";
import { pushAuthToDesktopPet } from "@/lib/desktopBridge";
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Gift,
  LogOut,
  PartyPopper,
  Shield,
  Sparkles,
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
  user: { id: string; email: string };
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
  const colors = ["#f97316", "#facc15", "#34d399", "#38bdf8", "#a855f7", "#ffffff"];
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
  const [desktopAutoSynced, setDesktopAutoSynced] = useState(false);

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
  const [celebrationPet, setCelebrationPet] = useState<{
    pet: PetCatalogItem;
    claimNumber: number;
  } | null>(null);

  const normalPets = allPets.filter((p) => p.rarity === "normal");
  const unlockedSet = new Set(unlockedIds);
  const myPets = allPets.filter((p) => unlockedSet.has(p.id) || vipActive);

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
    <div className="min-h-screen bg-[#090d1a] text-slate-100 px-4 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to FoxPet AI
          </Link>
          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-semibold hover:bg-amber-500/25"
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Dashboard
              </Link>
            )}
            <button
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Account Header Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-orange-500/15 border border-orange-400/30 flex items-center justify-center">
              <User className="w-7 h-7 text-orange-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-white">{user.email}</h1>
                {vipActive && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    {vipPlan}
                  </span>
                )}
                {isAdmin && (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-300 text-[11px] font-semibold">
                    ADMIN
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 font-mono mt-1">
                Account ID: {user.id}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="text-right">
              <div className="text-2xl font-bold text-white">{myPets.length}</div>
              <div className="text-xs text-slate-400">Unlocked Companions</div>
            </div>
            {desktopAutoSynced && (
              <span className="text-[11px] text-emerald-300 font-medium">
                ● Desktop Pet Auto-Connected ✓
              </span>
            )}
            <div className="flex flex-wrap items-center gap-2">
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

        {/* Order History */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
          <h2 className="text-lg font-bold text-white mb-3">Order History</h2>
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
                    <th className="py-2 pr-4">Item</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Date</th>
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
                      <td className="py-2.5 pr-4 capitalize">{o.status}</td>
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
