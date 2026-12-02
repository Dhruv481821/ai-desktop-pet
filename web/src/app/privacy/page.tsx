import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-200 px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to FoxPet AI
        </Link>

        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 md:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-emerald-300 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            FoxPet AI · Privacy Policy
          </div>
          <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
          <p className="text-xs text-slate-400">
            Last updated: December 2, 2026
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              1. 100% Local-First Desktop Tracking
            </h2>
            <p>
              FoxPet AI stores all desktop activity logs, daily summaries,
              goals, and settings locally on your own Windows PC inside{" "}
              <code className="text-orange-300">data/activity.db</code> and{" "}
              <code className="text-orange-300">data/config.json</code>. FoxPet
              AI servers never receive or store your screenshots or browsing
              history.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              2. Strict Screenshot Vault &amp; Auto-Deletion
            </h2>
            <p>
              Screenshots are saved strictly in one local folder (
              <code className="text-orange-300">D:\AI_Pet_Screenshots</code> or{" "}
              <code className="text-orange-300">
                %LOCALAPPDATA%\AI_Pet_Screenshots
              </code>
              ). By default, screenshots are automatically deleted after your
              10:00 PM daily summary is generated. Privacy keyword filters
              automatically pause capture on sensitive windows (e.g., incognito,
              passwords, OTP, netbanking).
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              3. Your Gemini API Key
            </h2>
            <p>
              Screen understanding and chat requests go directly from your PC to
              Google&apos;s Gemini API using your own personal Google AI Studio
              key. Your key stays in your local configuration file.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              4. Account, Pet Unlocks &amp; Feedback Data
            </h2>
            <p>
              When you create an account on FoxPet AI, we store only your email
              address, unlocked pet IDs, VIP subscription status, payment
              receipts, and any feedback you submit via our feedback form. You
              can request account deletion anytime via the Feedback form.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
