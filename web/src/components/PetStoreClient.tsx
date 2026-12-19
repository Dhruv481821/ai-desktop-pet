"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Lock,
  LogIn,
  LogOut,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import PetPowerControl from "@/components/PetPowerControl";
import {
  controlDesktopPet,
  getDesktopPetStatus,
  pushAuthToDesktopPet,
} from "@/lib/desktopBridge";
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
  initialUserEmail?: string | null;
  initialUnlockedIds?: readonly string[];
  initialHasVip?: boolean;
  initialActivePetId?: string;
  initialPromoClaimed?: boolean;
  initialPromoRemaining?: number;
  autoSyncOnMount?: boolean;
}

type RarityFilter = "collection" | "normal" | "rare" | "super_rare" | "special";

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    const w = window as RazorpayWindow;
    if (w.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function PetStoreClient({
  initialPets,
  initialUserEmail = null,
  initialUnlockedIds = FREE_STARTER_IDS,
  initialHasVip = false,
  initialActivePetId = "fox",
  initialPromoClaimed = false,
  initialPromoRemaining = 100,
  autoSyncOnMount = false,
}: PetStoreClientProps) {
  const [filter, setFilter] = useState<RarityFilter>("collection");
  const [userEmail, setUserEmail] = useState<string | null>(initialUserEmail);
  const [hasVip, setHasVip] = useState(initialHasVip);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(
    () => new Set(initialUnlockedIds)
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [checkoutBusyId, setCheckoutBusyId] = useState<string | null>(null);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);
  const [selectedPet, setSelectedPet] = useState<PetCatalogItem | null>(null);
  const [activePetId, setActivePetId] = useState<string>(initialActivePetId);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [previewMood, setPreviewMood] = useState<"idle" | "happy" | "focused">("idle");
  const [petSize, setPetSize] = useState<"small" | "medium" | "large">("medium");
  const [promoClaimed, setPromoClaimed] = useState<boolean>(initialPromoClaimed);
  const [promoRemaining, setPromoRemaining] = useState<number>(initialPromoRemaining);
  const [claimingPetId, setClaimingPetId] = useState<string | null>(null);
  const [petSearch, setPetSearch] = useState("");

  const canClaimFree =
    !promoClaimed &&
    unlockedIds.size <= FREE_STARTER_IDS.length &&
    promoRemaining > 0;

  async function handleClaimFreePet(pet: PetCatalogItem) {
    if (!userEmail) {
      setAuthModalOpen(true);
      return;
    }
    setClaimingPetId(pet.id);
    setPurchaseNotice(null);
    try {
      const res = await fetch("/api/promo/claim-first-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ petId: pet.id }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setPromoClaimed(true);
        setPromoRemaining((prev) => Math.max(0, prev - 1));
        setUnlockedIds((prev) => new Set([...prev, pet.id]));
        setPurchaseNotice(
          `🎁 ${pet.name} claimed FREE! Added to My Collection ✓`
        );
      } else {
        setPurchaseNotice(json.error || "Could not claim free pet.");
      }
    } catch {
      setPurchaseNotice("Network error while claiming. Please try again.");
    } finally {
      setClaimingPetId(null);
    }
  }

  async function handleCoinUnlock(pet: PetCatalogItem) {
    if (!userEmail) {
      setAuthModalOpen(true);
      return;
    }
    setClaimingPetId(pet.id);
    setPurchaseNotice(null);
    try {
      const res = await fetch("/api/economy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unlock_pet", petId: pet.id }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setUnlockedIds((prev) => new Set([...prev, pet.id]));
        setPurchaseNotice(
          `Unlocked ${pet.name} with ${json.cost} FoxCoins! 🪙 (${json.economy?.coins ?? 0} remaining)`
        );
      } else {
        setPurchaseNotice(json.error || "Could not unlock with FoxCoins.");
      }
    } catch {
      setPurchaseNotice("Network error while unlocking with FoxCoins.");
    } finally {
      setClaimingPetId(null);
    }
  }

  useEffect(() => {
    const navEntry = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (navEntry?.type === "reload") {
      if (window.location.hash) {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, []);

  const checkPromoStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/promo/claim-first-login");
      if (!res.ok) return;
      const json = await res.json();
      setPromoClaimed(Boolean(json.userClaim));
      if (typeof json.remaining === "number") {
        setPromoRemaining(json.remaining);
      }
    } catch {
      // Ignore transient promo fetch errors
    }
  }, []);

  useEffect(() => {
    if (!userEmail || promoClaimed) return;
    const t = setTimeout(() => {
      void checkPromoStatus();
    }, 1500);
    return () => clearTimeout(t);
  }, [checkPromoStatus, promoClaimed, userEmail]);

  useEffect(() => {
    void getDesktopPetStatus().then((st) => {
      if (st.running && st.size) {
        setPetSize(st.size);
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedPet) return;
    setPreviewMood("idle");
  }, [selectedPet]);

  const supabaseConfigured = isSupabaseConfigured();

  const refreshMyPets = useCallback(async () => {
    const res = await fetch("/api/my-pets");
    if (!res.ok) return;
    const json = await res.json();
    if (Array.isArray(json.unlockedPetIds)) {
      setUnlockedIds(new Set(json.unlockedPetIds));
    }
    if (typeof json.user?.activePetId === "string" && json.user.activePetId) {
      setActivePetId(json.user.activePetId);
    }
    setHasVip(Boolean(json.hasActiveVip));
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;

    async function syncSession(fetchPets: boolean) {
      if (!supabase) return;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      const user = session?.user ?? null;
      if (user) {
        setUserEmail(user.email ?? "Signed-in User");
        if (fetchPets) {
          await refreshMyPets();
        }
      } else {
        setUserEmail(null);
        setHasVip(false);
        setUnlockedIds(new Set(FREE_STARTER_IDS));
      }
    }

    // SSR already hydrated initialEmail/unlockedIds; static routes pass autoSyncOnMount=true
    void syncSession(autoSyncOnMount);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "TOKEN_REFRESHED") {
        void syncSession(event === "SIGNED_IN");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [autoSyncOnMount, refreshMyPets]);

  const collectionCount = useMemo(
    () =>
      initialPets.filter((p) => unlockedIds.has(p.id) || p.is_free || hasVip)
        .length,
    [hasVip, initialPets, unlockedIds]
  );

  const filteredPets = useMemo(() => {
    const base =
      filter === "collection"
        ? initialPets.filter(
            (p) => unlockedIds.has(p.id) || p.is_free || hasVip
          )
        : initialPets.filter((p) => p.rarity === filter);
    const q = petSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
    );
  }, [filter, hasVip, initialPets, petSearch, unlockedIds]);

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
        redirectTo: `${window.location.origin}/auth/callback?next=/`,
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
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/`,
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
    setHasVip(false);
    setUnlockedIds(new Set(FREE_STARTER_IDS));
  }

  async function startCheckout(
    itemType:
      | "pet"
      | "vip_monthly"
      | "vip_yearly"
      | "special_vip_monthly"
      | "special_vip_yearly",
    petId?: string,
    label?: string
  ) {
    if (!userEmail) {
      setAuthModalOpen(true);
      return;
    }

    const busyKey = petId ?? itemType;
    setCheckoutBusyId(busyKey);
    setPurchaseNotice(null);

    try {
      const orderRes = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemType, petId }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        setPurchaseNotice(
          orderData.error || "Unable to start checkout right now."
        );
        return;
      }

      const loaded = await loadRazorpayScript();
      const RazorpayCtor = (window as RazorpayWindow).Razorpay;
      if (!loaded || !RazorpayCtor) {
        setPurchaseNotice("Failed to load Razorpay Checkout script.");
        return;
      }

      const rzp = new RazorpayCtor({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: "FoxPet AI",
        description: orderData.itemName ?? label ?? "FoxPet Companion Unlock",
        order_id: orderData.orderId,
        prefill: {
          email: orderData.userEmail ?? userEmail ?? undefined,
        },
        theme: {
          color: "#f97316",
        },
        handler: async (response: RazorpayResponse) => {
          const verifyRes = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          const verifyJson = await verifyRes.json();
          if (verifyRes.ok && verifyJson.ok) {
            await refreshMyPets();
            setPurchaseNotice(
              `Payment verified! ${orderData.itemName} is now unlocked on your FoxDesk account.`
            );
          } else {
            setPurchaseNotice(
              verifyJson.error || "Payment verification failed."
            );
          }
        },
      });

      rzp.open();
    } catch {
      setPurchaseNotice("Network error while creating payment order.");
    } finally {
      setCheckoutBusyId(null);
    }
  }

  function handleUnlockClick(pet: PetCatalogItem) {
    if (unlockedIds.has(pet.id) || hasVip || pet.is_free) {
      setSelectedPet(pet);
      return;
    }
    void startCheckout("pet", pet.id, pet.name);
  }

  async function handleActivatePet(pet: PetCatalogItem) {
    const supabase = createSupabaseBrowserClient();
    setActivatingId(pet.id);
    try {
      if (userEmail) {
        const res = await fetch("/api/profile/active-pet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ petId: pet.id }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          setPurchaseNotice(j.error || "Could not switch pet. Please try again.");
          return;
        }
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session?.access_token) {
            await pushAuthToDesktopPet({
              accessToken: data.session.access_token,
              email: userEmail,
              activePetId: pet.id,
            });
          }
        }
      } else {
        await pushAuthToDesktopPet({
          accessToken: "",
          email: null,
          activePetId: pet.id,
        });
      }
      setActivePetId(pet.id);
      setPurchaseNotice(`${pet.name} is now your Active Companion! ✨`);
      setSelectedPet(null);
    } finally {
      setActivatingId(null);
    }
  }

  const tabs: { id: RarityFilter; label: string }[] = [
    { id: "collection", label: `My Collection (${collectionCount})` },
    { id: "normal", label: "Normal" },
    { id: "rare", label: "Rare" },
    { id: "super_rare", label: "Super Rare" },
    { id: "special", label: "Special ✨" },
  ];

  return (
    <section id="store" className="py-16 px-4 sm:px-6 lg:px-10 xl:px-12 max-w-[1440px] mx-auto w-full">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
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
            and Super Rare companions via UPI/Card or get the VIP All-Access
            Pass.
          </p>
        </div>
      </div>

      {/* First-100 Launch Promo Banner (hidden once user has claimed or has unlocked pets) */}
      {canClaimFree && (
        <div className="mb-4 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-sky-500/10 border border-emerald-400/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-emerald-100">
            <span className="font-bold text-emerald-300 uppercase tracking-wider">
              🎁 First 100 Launch Offer ({promoRemaining}/100 left):
            </span>{" "}
            Pick any <strong>Normal</strong> pet below by its image and click{" "}
            <strong>Claim FREE</strong>!
          </div>
          <button
            type="button"
            onClick={() => setFilter("normal")}
            className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs shrink-0 text-center transition cursor-pointer"
          >
            {userEmail ? "Pick Normal Pet Below ↓" : "View Normal Pets ↓"}
          </button>
        </div>
      )}

      {/* VIP All-Access Pass Banner */}
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-purple-500/15 border border-amber-400/30 p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold uppercase tracking-wider">
            <Crown className="w-4 h-4" />
            VIP All-Access Pass
          </div>
          <h3 className="text-lg font-bold text-white mt-0.5">
            Unlock Every Normal, Rare &amp; Super Rare Pet Instantly
          </h3>
          <p className="text-xs text-slate-300 mt-1">
            Includes all current &amp; upcoming 100+ companions + automatic sync
            with AIDesktopPet.exe.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          {hasVip ? (
            <span className="px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              VIP Pass Active
            </span>
          ) : (
            <>
              <button
                onClick={() =>
                  void startCheckout("vip_monthly", undefined, "VIP Monthly")
                }
                disabled={checkoutBusyId === "vip_monthly"}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {checkoutBusyId === "vip_monthly"
                  ? "Opening..."
                  : "VIP Monthly · ₹99/mo"}
              </button>
              <button
                onClick={() =>
                  void startCheckout("vip_yearly", undefined, "VIP Yearly")
                }
                disabled={checkoutBusyId === "vip_yearly"}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {checkoutBusyId === "vip_yearly"
                  ? "Opening..."
                  : "VIP Yearly · ₹499/yr"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Special VIP Pass Banner (₹299/mo · ₹499/yr) */}
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-rose-500/15 via-fuchsia-500/10 to-amber-500/15 border border-rose-400/35 p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-rose-300 text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            Special-Grade VIP Pass
          </div>
          <h3 className="text-lg font-bold text-white mt-0.5">
            Unlock All Special-Grade Sovereign Characters ✨
          </h3>
          <p className="text-xs text-slate-300 mt-1">
            Includes Harry Potter, Hermione Granger, Ron Weasley, Dobby, Dumbledore &amp; Snape Special-Grade Wizarding companions!
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          {hasVip ? (
            <span className="px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Special VIP Active
            </span>
          ) : (
            <>
              <button
                onClick={() =>
                  void startCheckout(
                    "special_vip_monthly",
                    undefined,
                    "Special VIP Monthly"
                  )
                }
                disabled={checkoutBusyId === "special_vip_monthly"}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:brightness-110 text-slate-950 font-bold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {checkoutBusyId === "special_vip_monthly"
                  ? "Opening..."
                  : "Special VIP Monthly · ₹299/mo"}
              </button>
              <button
                onClick={() =>
                  void startCheckout(
                    "special_vip_yearly",
                    undefined,
                    "Special VIP Yearly"
                  )
                }
                disabled={checkoutBusyId === "special_vip_yearly"}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-rose-400/35 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-60"
              >
                {checkoutBusyId === "special_vip_yearly"
                  ? "Opening..."
                  : "Special VIP Yearly · ₹499/yr"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Rarity Filter Tabs + Pet Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-2">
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

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={petSearch}
            onChange={(e) => setPetSearch(e.target.value)}
            placeholder="Search pets by name..."
            className="w-full rounded-full bg-white/5 border border-white/10 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400/50"
          />
        </div>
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

      {/* Pet Cards Grid (2 per row on mobile, up to 6 per row on desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
        {filteredPets.map((pet, idx) => {
          const meta = RARITY_META[pet.rarity];
          const isUnlocked = unlockedIds.has(pet.id) || pet.is_free || hasVip;
          const isActive = activePetId === pet.id;
          const isBusy = checkoutBusyId === pet.id;

          return (
            <div
              key={pet.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedPet(pet)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedPet(pet);
                }
              }}
              className={`rounded-2xl bg-[#11172a]/90 border ${
                isActive ? "border-orange-400/70 shadow-lg shadow-orange-500/10" : meta.borderClass
              } p-4 flex flex-col justify-between hover:border-white/35 hover:-translate-y-0.5 transition cursor-pointer`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                  {isActive ? (
                    <span className="text-xs font-semibold text-orange-300">
                      ● Active
                    </span>
                  ) : !isUnlocked ? (
                    <span className="text-xs font-semibold text-slate-200">
                      {pet.is_free ? "FREE" : `₹${pet.price_inr}`}
                    </span>
                  ) : null}
                </div>

                <div className="h-32 rounded-xl bg-gradient-to-b from-white/5 to-transparent flex items-center justify-center mb-3 relative overflow-hidden">
                  {pet.preview_image_url ? (
                    <img
                      src={pet.preview_image_url}
                      alt={pet.name}
                      width={96}
                      height={96}
                      loading={idx < 6 ? "eager" : "lazy"}
                      decoding="async"
                      className="h-24 w-24 object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.6)]"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center px-3">
                      <div
                        className="w-12 h-12 rounded-2xl flex items-center justify-center border border-white/15 mb-1.5"
                        style={{ backgroundColor: `${pet.accent_color}22` }}
                      >
                        <Sparkles
                          className="w-5 h-5"
                          style={{ color: pet.accent_color }}
                        />
                      </div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        Artwork Soon
                      </span>
                    </div>
                  )}
                </div>

                <h3 className="text-base font-semibold text-white">
                  {pet.name}
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  {pet.tagline}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isUnlocked && canClaimFree && pet.rarity === "normal") {
                    void handleClaimFreePet(pet);
                  } else {
                    handleUnlockClick(pet);
                  }
                }}
                disabled={isBusy || claimingPetId === pet.id}
                className={`mt-4 w-full py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60 ${
                  isActive
                    ? "bg-orange-500/20 text-orange-300 border border-orange-400/40"
                    : isUnlocked
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/20"
                    : canClaimFree && pet.rarity === "normal"
                    ? "bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold"
                    : "bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 hover:brightness-110"
                }`}
              >
                {isActive ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Active Pet ✓
                  </>
                ) : isUnlocked ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    {pet.is_free ? "View & Activate" : "Unlocked · Activate"}
                  </>
                ) : canClaimFree && pet.rarity === "normal" ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    {claimingPetId === pet.id ? "Claiming..." : "🎁 Claim FREE"}
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    {isBusy ? "Opening Checkout..." : `Unlock · ₹${pet.price_inr}`}
                  </>
                )}
              </button>

              {!isUnlocked && !pet.is_free && pet.price_inr > 0 && !(canClaimFree && pet.rarity === "normal") && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleCoinUnlock(pet);
                  }}
                  disabled={claimingPetId === pet.id}
                  className="mt-1.5 w-full py-1.5 px-3 rounded-xl text-[11px] font-semibold bg-white/5 hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/40 text-amber-300 transition cursor-pointer disabled:opacity-60"
                >
                  {claimingPetId === pet.id
                    ? "Unlocking..."
                    : `🪙 Unlock · ${
                        pet.rarity === "special"
                          ? pet.price_inr * 10
                          : pet.rarity === "super_rare"
                            ? pet.price_inr * 8
                            : pet.rarity === "rare"
                              ? pet.price_inr * 6
                              : pet.price_inr * 5
                      } FoxCoins`}
                </button>
              )}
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
                FoxPet AI Account Sign In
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

      {/* Pet Quick-Activate / Preview Modal */}
      {selectedPet && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setSelectedPet(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-gradient-to-b from-[#161f38] to-[#0b1021] border border-white/15 p-6 md:p-8 shadow-2xl relative text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPet(null)}
              className="absolute right-5 top-5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span
              className={`inline-block text-xs font-semibold px-3 py-1 rounded-full border ${
                RARITY_META[selectedPet.rarity].badgeClass
              }`}
            >
              {RARITY_META[selectedPet.rarity].label}
              {!(
                unlockedIds.has(selectedPet.id) ||
                selectedPet.is_free ||
                hasVip
              ) && ` · ₹${selectedPet.price_inr}`}
            </span>

            <div className="relative my-5 flex items-center justify-center">
              <div
                className="absolute w-44 h-44 rounded-full blur-3xl opacity-35"
                style={{ backgroundColor: selectedPet.accent_color }}
              />
              {selectedPet.preview_image_url ? (
                <img
                  src={
                    selectedPet.id === "fox" && previewMood === "happy"
                      ? "/assets/fox_happy.png"
                      : selectedPet.id === "fox" && previewMood === "focused"
                      ? "/assets/fox_focused.png"
                      : selectedPet.preview_image_url
                  }
                  alt={selectedPet.name}
                  className={`relative w-44 h-44 object-contain drop-shadow-[0_20px_35px_rgba(0,0,0,0.8)] transition-all duration-300 ${
                    previewMood === "happy"
                      ? "animate-bounce"
                      : previewMood === "focused"
                      ? "ring-2 ring-indigo-400/50 rounded-full p-2"
                      : ""
                  }`}
                />
              ) : (
                <Sparkles
                  className="relative w-24 h-24"
                  style={{ color: selectedPet.accent_color }}
                />
              )}
            </div>

            {/* 1. Expression Preview */}
            <div className="flex items-center justify-center gap-1.5 mb-4">
              {(
                [
                  { id: "idle", label: "😌 Idle" },
                  { id: "happy", label: "✨ Happy" },
                  { id: "focused", label: "🎯 Focused" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPreviewMood(m.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                    previewMood === m.id
                      ? "bg-orange-500/20 text-orange-300 border-orange-400/50"
                      : "bg-white/5 text-slate-400 border-white/10 hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <h3 className="text-2xl font-extrabold text-white">
              {selectedPet.name}
            </h3>
            <p className="text-sm text-slate-300 mt-1.5">{selectedPet.tagline}</p>

            <div className="mt-6 flex flex-wrap gap-2.5 justify-center items-center">
              {unlockedIds.has(selectedPet.id) ||
              selectedPet.is_free ||
              hasVip ? (
                <button
                  type="button"
                  onClick={() => void handleActivatePet(selectedPet)}
                  disabled={
                    activePetId === selectedPet.id ||
                    activatingId === selectedPet.id
                  }
                  className={`px-5 py-2.5 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                    activePetId === selectedPet.id
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 cursor-default"
                      : "bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 hover:brightness-110"
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {activePetId === selectedPet.id
                    ? "Currently Active ✓"
                    : activatingId === selectedPet.id
                    ? "Activating..."
                    : "Activate This Pet ✨"}
                </button>
              ) : canClaimFree && selectedPet.rarity === "normal" ? (
                <button
                  type="button"
                  disabled={claimingPetId === selectedPet.id}
                  onClick={async () => {
                    const p = selectedPet;
                    await handleClaimFreePet(p);
                    setSelectedPet(null);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  {claimingPetId === selectedPet.id
                    ? "Claiming..."
                    : `🎁 Claim ${selectedPet.name} FREE`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const p = selectedPet;
                    setSelectedPet(null);
                    void startCheckout("pet", p.id, p.name);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 hover:brightness-110 transition cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  Unlock {selectedPet.name} · ₹{selectedPet.price_inr}
                </button>
              )}

              {/* 5. Launch / Turn Off Desktop Pet */}
              <PetPowerControl />

              <button
                type="button"
                onClick={() => setSelectedPet(null)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-medium transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
