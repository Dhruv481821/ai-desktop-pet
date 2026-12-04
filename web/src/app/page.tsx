import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  Download,
  KeyRound,
  MessageSquare,
  Moon,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import FeedbackSection from "@/components/FeedbackSection";
import NavbarAuth from "@/components/NavbarAuth";
import NavbarMessages from "@/components/NavbarMessages";
import NavbarNotifications from "@/components/NavbarNotifications";
import NavbarSearch from "@/components/NavbarSearch";
import PetPowerControl from "@/components/PetPowerControl";
import PetStoreClient from "@/components/PetStoreClient";
import {
  FALLBACK_PET_CATALOG,
  FREE_STARTER_IDS,
  type PetCatalogItem,
} from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAuthorizedAdmin } from "@/lib/adminAuth";

let cachedCatalog: { data: PetCatalogItem[]; expiresAt: number } | null = null;
let cachedPromoCount: { count: number; expiresAt: number } | null = null;

async function loadPetCatalog(): Promise<PetCatalogItem[]> {
  if (cachedCatalog && Date.now() < cachedCatalog.expiresAt) {
    return cachedCatalog.data;
  }
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return FALLBACK_PET_CATALOG;

    const { data, error } = await supabase
      .from("pet_catalog")
      .select(
        "id, name, tagline, rarity, price_inr, price_usd_cents, is_free, accent_color, preview_image_url, sprite_pack_url, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return FALLBACK_PET_CATALOG;
    }
    const fallbackImgMap = new Map(
      FALLBACK_PET_CATALOG.map((p) => [p.id, p.preview_image_url])
    );
    const dbPets = (data as PetCatalogItem[]).map((item) => ({
      ...item,
      preview_image_url:
        fallbackImgMap.get(item.id) || item.preview_image_url || null,
    }));
    const dbIds = new Set(dbPets.map((p) => p.id));
    const extraLocal = FALLBACK_PET_CATALOG.filter((p) => !dbIds.has(p.id));
    const merged = [...dbPets, ...extraLocal];
    cachedCatalog = { data: merged, expiresAt: Date.now() + 60_000 };
    return merged;
  } catch {
    return FALLBACK_PET_CATALOG;
  }
}

async function getPromoClaimCount(
  admin: ReturnType<typeof createSupabaseAdminClient>
): Promise<number> {
  if (!admin) return 0;
  if (cachedPromoCount && Date.now() < cachedPromoCount.expiresAt) {
    return cachedPromoCount.count;
  }
  const { count } = await admin
    .from("launch_promo_claims")
    .select("user_id", { count: "exact", head: true });
  const val = count ?? 0;
  cachedPromoCount = { count: val, expiresAt: Date.now() + 30_000 };
  return val;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ desktop?: string }>;
}) {
  const [{ desktop }, reqHeaders] = await Promise.all([
    searchParams,
    headers(),
  ]);
  const ua = reqHeaders.get("user-agent") ?? "";
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  if (isMobileUa && desktop !== "1") {
    redirect("/app");
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  const [pets, authUser] = await Promise.all([
    loadPetCatalog(),
    supabase
      ? supabase.auth.getUser().then((r) => r.data.user ?? null).catch(() => null)
      : Promise.resolve(null),
  ]);
  const initialEmail = authUser?.email ?? null;
  const initialAvatarUrl =
    typeof authUser?.user_metadata?.avatar_url === "string"
      ? authUser.user_metadata.avatar_url
      : null;
  const initialActivePetId =
    typeof authUser?.user_metadata?.active_pet_id === "string" &&
    authUser.user_metadata.active_pet_id
      ? authUser.user_metadata.active_pet_id
      : "fox";

  const unlockedSet = new Set<string>(FREE_STARTER_IDS);
  let initialHasVip = false;
  let initialPromoClaimed = false;
  let initialPromoRemaining = 100;

  const [promoCount, unlockedRes, subRes, promoClaimRes] = await Promise.all([
    getPromoClaimCount(admin),
    authUser && supabase
      ? supabase
          .from("user_unlocked_pets")
          .select("pet_id")
          .eq("user_id", authUser.id)
      : Promise.resolve({ data: null }),
    authUser && supabase
      ? supabase
          .from("subscriptions")
          .select("status, current_period_end")
          .eq("user_id", authUser.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    authUser && admin
      ? admin
          .from("launch_promo_claims")
          .select("user_id, pet_id")
          .eq("user_id", authUser.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (typeof promoCount === "number") {
    initialPromoRemaining = Math.max(0, 100 - promoCount);
  }
  for (const row of unlockedRes.data ?? []) {
    if (row.pet_id) unlockedSet.add(row.pet_id);
  }
  if (
    subRes.data?.status === "active" &&
    (!subRes.data.current_period_end ||
      new Date(subRes.data.current_period_end).getTime() > Date.now())
  ) {
    initialHasVip = true;
  }
  if (authUser?.email && (await isAuthorizedAdmin(authUser.email))) {
    initialHasVip = true;
  }
  if (promoClaimRes.data || unlockedSet.size > FREE_STARTER_IDS.length) {
    initialPromoClaimed = true;
  }

  const highlights = [
    {
      icon: Zap,
      title: "Zero Manual Timers",
      desc: "Auto-tracks Coding, Study & Browsing every 5s via Gemini Vision.",
    },
    {
      icon: ShieldCheck,
      title: "Auto-Deleted Screenshots",
      desc: "Locked to 1 local folder & wiped automatically after 10 PM summary.",
    },
    {
      icon: Moon,
      title: "10 PM Voice Coaching",
      desc: "Tells you what you did, what distracted you & tomorrow's 3 steps.",
    },
    {
      icon: MessageSquare,
      title: "Ask Pet Anytime",
      desc: "Chat about today's timeline or get instant help on your live screen.",
    },
  ];

  const apiSteps = [
    {
      step: "Step 1",
      title: "Open Google AI Studio",
      desc: (
        <>
          Visit{" "}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="text-orange-400 hover:text-orange-300 underline font-medium"
          >
            aistudio.google.com/apikey
          </a>{" "}
          and sign in with your free Google account.
        </>
      ),
    },
    {
      step: "Step 2",
      title: "Create Free API Key",
      desc: "Click Create API key → select a project → copy your AIza... key.",
    },
    {
      step: "Step 3",
      title: "Paste in Welcome Wizard",
      desc: "Launch AIDesktopPet.exe and paste your key into Gemini API Key.",
    },
    {
      step: "Step 4",
      title: "100% Free Tier",
      desc: "No credit card required — Gemini Flash free tier powers daily tracking.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.16),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(249,115,22,0.12),_transparent_50%)]">
      {/* Top Navbar — Redesigned (No Download button in Navbar) */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#090d1a]/85 border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 h-16 flex items-center justify-between gap-3">
          <a href="#" className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/app_icon.png"
              alt="FoxPet AI Logo"
              className="w-9 h-9 rounded-xl shadow"
            />
            <span className="font-bold text-lg tracking-tight text-white">
              FoxPet <span className="text-orange-400">AI</span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-full bg-white/[0.04] border border-white/10 text-xs font-medium text-slate-300">
            <a
              href="#store"
              className="px-3 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition"
            >
              Pet Store
            </a>
            <a
              href="/focus"
              className="px-3 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition"
            >
              Focus
            </a>
            <a
              href="/rooms"
              className="px-3 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition"
            >
              Rooms
            </a>
            <a
              href="/feed"
              className="px-3 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition"
            >
              Feed
            </a>
            <a
              href="#feedback"
              className="px-3 py-1.5 rounded-full hover:bg-white/10 hover:text-white transition"
            >
              Feedback
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href="/feed?compose=1"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/40 text-orange-300 text-xs font-bold transition shrink-0"
            >
              + Post
            </a>
            <NavbarSearch />
            <NavbarNotifications initialSignedIn={Boolean(initialEmail)} />
            <NavbarMessages initialSignedIn={Boolean(initialEmail)} />
            <NavbarAuth
              initialEmail={initialEmail}
              initialAvatarUrl={initialAvatarUrl}
            />
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="pt-8 pb-8 px-4 sm:px-6 lg:px-10 xl:px-12 max-w-[1440px] mx-auto">
          <div className="rounded-3xl bg-white/[0.04] border border-white/10 px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16 lg:min-h-[460px] grid lg:grid-cols-[1.4fr_0.8fr] gap-8 items-center shadow-2xl">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 text-xs font-medium mb-4">
                <Sparkles className="w-3.5 h-3.5" />
                Powered by Gemini Vision · Windows 10/11
              </div>
              <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white leading-[1.12]">
                Your Desktop. Your AI Companion.
              </h1>
              <p className="text-slate-300 mt-4 text-sm md:text-base leading-relaxed max-w-xl">
                Meet your floating 3D AI Fox that quietly understands what
                you&apos;re working on every 5 seconds, nudges you back to focus,
                answers questions about your day, and delivers an honest 10:00
                PM daily review — while keeping your screenshots strictly local.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a
                  href="/download/AIDesktopPet-Windows.zip"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-sm shadow-lg shadow-indigo-500/30 transition"
                >
                  <Download className="w-4 h-4" />
                  Download for Windows
                </a>
                <a
                  href="#store"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm transition"
                >
                  🦊 Browse Pet Store
                </a>
                <a
                  href="#api-guide"
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-sm font-medium transition"
                >
                  <KeyRound className="w-4 h-4 text-amber-400" />
                  Free API Key
                </a>
                <PetPowerControl />
              </div>

              <p className="mt-3 text-xs text-slate-400">
                First launch tip: if Windows SmartScreen appears, click{" "}
                <span className="text-slate-200 font-medium">
                  More info → Run anyway
                </span>
                .
              </p>
            </div>

            <div className="flex flex-col items-center justify-center">
              <div className="relative flex items-center justify-center">
                <div className="absolute w-72 h-72 rounded-full bg-orange-500/20 blur-3xl" />
                <img
                  src="/assets/fox_happy.png"
                  alt="FoxPet AI Companion"
                  className="relative w-64 h-64 sm:w-72 sm:h-72 lg:w-80 lg:h-80 object-contain drop-shadow-[0_20px_35px_rgba(0,0,0,0.7)]"
                />
              </div>
            </div>
          </div>

          {/* 4-Card Highlight Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-5">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white/[0.03] border border-white/10 p-4"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Icon className="w-4 h-4 text-orange-400 shrink-0" />
                    {item.title}
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Interactive Pet Store */}
        <PetStoreClient
          initialPets={pets}
          initialUserEmail={initialEmail}
          initialUnlockedIds={Array.from(unlockedSet)}
          initialHasVip={initialHasVip}
          initialActivePetId={initialActivePetId}
          initialPromoClaimed={initialPromoClaimed}
          initialPromoRemaining={initialPromoRemaining}
        />

        {/* Free API Key Setup */}
        <section id="api-guide" className="py-12 px-4 sm:px-6 lg:px-10 xl:px-12 max-w-[1440px] mx-auto">
          <div className="rounded-3xl bg-white/[0.03] border border-white/10 p-6 md:p-8">
            <h2 className="text-2xl font-bold text-white mb-2">
              How to Get Your Free Gemini API Key
            </h2>
            <p className="text-sm text-slate-400 mb-6">
              Bring your own free Google AI Studio key — zero middleman markup
              and your screenshots go directly from your PC to Google Gemini.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {apiSteps.map((s) => (
                <div
                  key={s.step}
                  className="rounded-2xl bg-[#0d1326] border border-white/10 p-4"
                >
                  <span className="text-xs font-semibold text-orange-400">
                    {s.step}
                  </span>
                  <h3 className="text-sm font-semibold text-white mt-1">
                    {s.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    {s.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy & Local Storage */}
        <section id="privacy" className="py-8 px-4 sm:px-6 lg:px-10 xl:px-12 max-w-[1440px] mx-auto">
          <div className="rounded-3xl bg-emerald-500/[0.05] border border-emerald-400/20 p-6 md:p-8 grid md:grid-cols-2 gap-6 items-center">
            <div>
              <h2 className="text-2xl font-bold text-white">
                100% Private &amp; Local
              </h2>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                Your screenshots and daily activity stay strictly on your own PC
                and are never uploaded to our servers. We only save your account
                email and unlocked pets so your collection stays synced.
              </p>
            </div>
            <div
              id="download"
              className="rounded-2xl bg-[#0d1326] border border-indigo-400/25 p-6 flex flex-col gap-4 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
                    ✓ Official Windows Release
                  </span>
                  <h3 className="text-base font-bold text-white mt-2">
                    FoxPet AI Desktop App
                  </h3>
                </div>
                <div className="text-right text-xs text-slate-400">
                  <div className="font-semibold text-slate-200">v1.0.0</div>
                  <div>59.9 MB · 64-bit</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-300">
                <div className="rounded-lg bg-white/[0.03] border border-white/10 px-2.5 py-2 text-center">
                  Windows 10/11
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/10 px-2.5 py-2 text-center">
                  100% Local
                </div>
                <div className="rounded-lg bg-white/[0.03] border border-white/10 px-2.5 py-2 text-center">
                  Auto-Syncs
                </div>
              </div>

              <a
                href="/download/AIDesktopPet-Windows.zip"
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:brightness-110 text-white font-bold text-sm text-center transition shadow-lg shadow-indigo-500/25 inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download for Windows (ZIP)
              </a>
              <p className="text-[11px] text-slate-400 text-center">
                Extract ZIP → run <span className="text-slate-200">AIDesktopPet.exe</span>. If SmartScreen appears, click{" "}
                <span className="text-slate-200">More info → Run anyway</span>.
              </p>
            </div>
          </div>
        </section>

        {/* Community Feedback Form */}
        <FeedbackSection />
      </main>

      <footer className="border-t border-white/10 py-8 px-4 sm:px-6 lg:px-10 xl:px-12 text-xs text-slate-400">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>© 2026 FoxPet AI (foxpetai). All rights reserved.</span>
          <div className="flex flex-wrap items-center gap-5">
            <a href="/privacy" className="hover:text-white transition">
              Privacy Policy
            </a>
            <a href="/terms" className="hover:text-white transition">
              Terms &amp; Conditions
            </a>
            <a href="#feedback" className="hover:text-white transition">
              Feedback
            </a>
            <a href="/auth" className="hover:text-white transition">
              Sign In
            </a>
            <a href="/profile" className="hover:text-white transition">
              Profile
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
