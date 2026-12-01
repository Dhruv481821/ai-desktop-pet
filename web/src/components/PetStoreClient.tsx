"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Lock,
  LogIn,
  LogOut,
  Sparkles,
  X,
} from "lucide-react";
import {
  FREE_STARTER_IDS,
  RARITY_META,
  type PetCatalogItem,
  type PetRarity,
} from "@/lib/pets";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

interface PetStoreClientProps {
  initialPets: PetCatalogItem[];
}

type RarityFilter = "all" | PetRarity;

export default function PetStoreClient({ initialPets }: PetStoreClientProps) {
  const [filter, setFilter] = useState<RarityFilter>("all");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(
    () => new Set(FREE_STARTER_IDS)
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);

  const supabaseConfigured = isSupabaseConfigured();

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;

    async function syncSession() {
      if (!supabase) return;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!active) return;

      if (user) {
        setUserEmail(user.email ?? "Signed-in User");
        const res = await fetch("/api/my-pets");
        if (res.ok) {
          const json = await res.json();
          if (active && Array.isArray(json.unlockedPetIds)) {
            setUnlockedIds(new Set(json.unlockedPetIds));
          }
        }
      } else {
        setUserEmail(null);
        setUnlockedIds(new Set(FREE_STARTER_IDS));
      }
    }

    syncSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      syncSession();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const filteredPets = useMemo(() => {
    if (filter === "all") return initialPets;
    return initialPets.filter((p) => p.rarity === filter);
  }, [filter, initialPets]);

  async function handleGoogleLogin() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setAuthMsg("Connect Supabase keys in .env.local first to enable login.");
      return;
    }
    setAuthLoading(true);
    setAuthMsg(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/#store`,
      },
    });
    if (error) {
      setAuthMsg(error.message);
      setAuthLoading(false);
    }
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setAuthMsg("Connect Supabase keys in .env.local first to enable login.");
      return;
    }
    if (!emailInput.trim()) return;
    setAuthLoading(true);
    setAuthMsg(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: emailInput.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/#store`,
      },
    });
    setAuthLoading(false);
    if (error) {
      setAuthMsg(error.message);
    } else {
      setAuthMsg("Check your inbox for the one-click login link!");
    }
  }

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserEmail(null);
    setUnlockedIds(new Set(FREE_STARTER_IDS));
  }

  function handleUnlockClick(pet: PetCatalogItem) {
    if (unlockedIds.has(pet.id)) {
      setPurchaseNotice(
        `${pet.name} is already unlocked on your account! Open AIDesktopPet.exe to switch to it.`
      );
      return;
    }
    if (!userEmail) {
      setAuthModalOpen(true);
      return;
    }
    setPurchaseNotice(
      `${pet.name} (${RARITY_META[pet.rarity].label} — ₹${pet.price_inr}) is ready for Step 2 (Razorpay/Stripe Checkout). Your account (${userEmail}) is synced!`
    );
  }

  const tabs: { id: RarityFilter; label: string }[] = [
    { id: "all", label: `All (${initialPets.length})` },
    { id: "free", label: "Free Starter (3)" },
    { id: "normal", label: "Normal" },
    { id: "rare", label: "Rare" },
    { id: "super_rare", label: "Super Rare" },
  ];

  return (
    <section id="store" className="py-16 px-4 max-w-6xl mx-auto w-full">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-400/30 text-orange-300 text-xs font-medium mb-3">
            <Crown className="w-3.5 h-3.5" />
            Collectible Pet Store · 3 Free + 100+ Planned
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-white">
            Choose Your Companion Rarity
          </h2>
          <p className="text-slate-400 mt-1 text-sm max-w-2xl">
            Start free with Fox, Tabby Kitten, and Owl Bot. Unlock Normal, Rare,
            and Super Rare companions synced directly to your FoxDesk account.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {userEmail ? (
            <div className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2">
              <span className="text-xs text-emerald-300 font-medium truncate max-w-[180px]">
                {userEmail}
              </span>
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium text-white transition cursor-pointer"
            >
              <LogIn className="w-4 h-4 text-orange-400" />
              Sign In to Sync Pets
            </button>
          )}
        </div>
      </div>

      {/* Rarity Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        {tabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                active
                  ? "bg-orange-500 text-white border-orange-400 shadow-lg shadow-orange-500/20"
                  : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {purchaseNotice && (
        <div className="mb-6 p-3.5 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-sm flex items-center justify-between gap-3">
          <span>{purchaseNotice}</span>
          <button
            onClick={() => setPurchaseNotice(null)}
            className="text-indigo-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pet Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filteredPets.map((pet) => {
          const meta = RARITY_META[pet.rarity];
          const isUnlocked = unlockedIds.has(pet.id) || pet.is_free;

          return (
            <div
              key={pet.id}
              className={`rounded-2xl bg-[#11172a]/90 border ${meta.borderClass} p-4 flex flex-col justify-between hover:border-white/25 transition`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                  <span className="text-xs font-semibold text-slate-200">
                    {pet.is_free ? "FREE" : `₹${pet.price_inr}`}
                  </span>
                </div>

                <div className="h-32 rounded-xl bg-gradient-to-b from-white/5 to-transparent flex items-center justify-center mb-3 relative overflow-hidden">
                  <img
                    src={pet.preview_image_url}
                    alt={pet.name}
                    className="h-24 w-24 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.6)]"
                  />
                </div>

                <h3 className="text-base font-semibold text-white">
                  {pet.name}
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {pet.tagline}
                </p>
              </div>

              <button
                onClick={() => handleUnlockClick(pet)}
                className={`mt-4 w-full py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  isUnlocked
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/20"
                    : "bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 hover:brightness-110"
                }`}
              >
                {isUnlocked ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {pet.is_free ? "Included Free" : "Unlocked"}
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    Unlock · ₹{pet.price_inr}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Sign In Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#11172a] border border-white/15 p-6 shadow-2xl relative">
            <button
              onClick={() => setAuthModalOpen(false)}
              className="absolute right-4 top-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 mb-2">
              <Sparkles className="w-5 h-5 text-orange-400" />
              <h3 className="text-lg font-bold text-white">
                FoxDesk Account Sign In
              </h3>
            </div>
            <p className="text-xs text-slate-400 mb-5">
              Sign in to sync your unlocked Normal, Rare, and Super Rare pets
              between the website and your Windows desktop app.
            </p>

            {!supabaseConfigured && (
              <div className="mb-4 p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs">
                Supabase environment variables are not connected yet. Add{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                in Vercel to activate live Google &amp; Email login.
              </div>
            )}

            <button
              onClick={handleGoogleLogin}
              disabled={authLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-white text-slate-900 font-semibold text-sm hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
            >
              Continue with Google
            </button>

            <div className="my-4 flex items-center gap-3 text-xs text-slate-500">
              <div className="h-px flex-1 bg-white/10" />
              OR EMAIL MAGIC LINK
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <form onSubmit={handleMagicLink} className="space-y-3">
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400"
              />
              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold text-sm transition cursor-pointer disabled:opacity-50"
              >
                {authLoading ? "Sending..." : "Send One-Click Login Link"}
              </button>
            </form>

            {authMsg && (
              <p className="mt-3 text-xs text-center text-emerald-300">
                {authMsg}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
