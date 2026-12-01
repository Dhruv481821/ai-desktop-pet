"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Gift,
  LogOut,
  Shield,
  Sparkles,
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

interface ProfileClientProps {
  user: { id: string; email: string };
  isAdmin: boolean;
  vipActive: boolean;
  vipPlan: string;
  unlockedPetIds: string[];
  allPets: PetCatalogItem[];
  promoRemaining: number;
  promoClaim: { pet_id: string; claim_number: number } | null;
  orders: OrderRow[];
}

export default function ProfileClient({
  user,
  isAdmin,
  vipActive,
  vipPlan,
  unlockedPetIds: initialUnlocked,
  allPets,
  promoRemaining: initialRemaining,
  promoClaim: initialClaim,
  orders,
}: ProfileClientProps) {
  const router = useRouter();
  const [unlockedIds, setUnlockedIds] = useState<string[]>(initialUnlocked);
  const [promoClaim, setPromoClaim] = useState(initialClaim);
  const [promoRemaining, setPromoRemaining] = useState(initialRemaining);
  const [selectedPromoPet, setSelectedPromoPet] = useState("panda");
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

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

  async function handleClaimPromo() {
    setClaiming(true);
    setClaimMsg(null);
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
        setClaimMsg(
          `Congrats! You claimed ${json.petName} free as Launch User #${json.claim.claim_number}!`
        );
      } else {
        setClaimMsg(json.error || "Could not claim reward.");
      }
    } catch {
      setClaimMsg("Network error while claiming.");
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
            Back to FoxDesk AI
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

          <div className="text-right">
            <div className="text-2xl font-bold text-white">{myPets.length}</div>
            <div className="text-xs text-slate-400">Unlocked Companions</div>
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
                account and syncs to AIDesktopPet.exe.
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
                  onClick={handleClaimPromo}
                  disabled={claiming}
                  className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-60"
                >
                  {claiming ? "Claiming..." : "Claim Free Pet"}
                </button>
              </div>
            )}
          </div>
          {claimMsg && (
            <p className="mt-3 text-xs text-emerald-200 font-medium">
              {claimMsg}
            </p>
          )}
        </div>

        {/* Unlocked Pets */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white">Your Companions</h2>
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
              return (
                <div
                  key={pet.id}
                  className="rounded-2xl bg-[#0d1326] border border-white/10 p-4 flex items-center gap-3.5"
                >
                  <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center shrink-0">
                    {pet.preview_image_url ? (
                      <img
                        src={pet.preview_image_url}
                        alt={pet.name}
                        className="w-10 h-10 object-contain"
                      />
                    ) : (
                      <Sparkles className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {pet.name}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Unlocked
                      </span>
                    </div>
                  </div>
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
    </div>
  );
}
