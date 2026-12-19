import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-200 px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to FoxPet AI
        </Link>

        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 md:p-8 space-y-5">
          <div className="flex items-center gap-2.5 text-emerald-300 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            FoxPet AI · Privacy Policy
          </div>
          <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
          <p className="text-xs text-slate-300">
            Last updated: December 19, 2026
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              1. 100% Local-First Desktop Tracking &amp; Minimal Data
            </h2>
            <p>
              FoxPet AI collects only the minimum data required to run your
              account (email address, display name/handle, unlocked pet IDs,
              VIP status, focus stats, and Razorpay order references). Desktop
              activity logs, daily summaries, and screenshots stay locally on
              your Windows PC and are never uploaded to FoxPet AI servers.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              2. Strict Screenshot Vault &amp; 10:00 PM Auto-Deletion
            </h2>
            <p>
              Screenshots are saved strictly in one private local folder on your
              computer and are automatically deleted after your 10:00 PM daily
              summary is generated. Privacy keyword filters automatically pause
              capture on sensitive windows (incognito, passwords, OTP,
              netbanking).
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              3. Third-Party SDKs &amp; Service Providers
            </h2>
            <p>
              We do not use advertising networks, data brokers, or cross-site
              tracking SDKs. We integrate only essential infrastructure providers:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong className="text-white">Supabase:</strong> Authentication
                and PostgreSQL database for account, pets, and social state.
              </li>
              <li>
                <strong className="text-white">Razorpay:</strong> PCI-DSS
                compliant payment processing in INR (card/UPI details are never
                stored on FoxPet AI servers).
              </li>
              <li>
                <strong className="text-white">Google OAuth &amp; Gemini API:</strong>{" "}
                Optional Google sign-in and direct PC-to-Gemini requests using
                your own personal API key.
              </li>
              <li>
                <strong className="text-white">Vercel:</strong> Web hosting and
                binary file delivery (Windows ZIP / Android APK).
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              4. Children&apos;s Privacy &amp; Age Consent
            </h2>
            <p>
              FoxPet AI is intended for users aged 13 and above (or with
              verified parent/guardian consent). During account registration,
              users must confirm age eligibility. If you believe a child under
              13 has provided personal data without parental consent, please
              request immediate deletion below.
            </p>
          </section>

          <section
            id="delete-data"
            className="space-y-2 text-sm leading-relaxed text-slate-200"
          >
            <h2 className="text-base font-semibold text-white">
              5. Your Rights, Data Deletion &amp; Email Opt-Out
            </h2>
            <p>
              You can delete your account and associated personal data anytime
              from{" "}
              <Link
                href="/settings"
                className="text-orange-400 hover:text-orange-300 underline"
              >
                Settings → Delete Account &amp; Data
              </Link>{" "}
              or via our{" "}
              <Link
                href="/unsubscribe"
                className="text-orange-400 hover:text-orange-300 underline"
              >
                Email Preferences / Unsubscribe
              </Link>{" "}
              page. See also our{" "}
              <Link
                href="/cookie-policy"
                className="text-orange-400 hover:text-orange-300 underline"
              >
                Cookie Policy
              </Link>{" "}
              and{" "}
              <Link
                href="/refund-policy"
                className="text-orange-400 hover:text-orange-300 underline"
              >
                Refund Policy
              </Link>
              .
            </p>
          </section>

          <section className="space-y-1 text-xs leading-relaxed text-slate-300 border-t border-white/10 pt-4">
            <h2 className="text-sm font-semibold text-white">
              Business &amp; Contact Details
            </h2>
            <p>
              <strong className="text-white">Business Name:</strong> FoxPet AI
              (Proprietor: Dhruv Sharma, India)
            </p>
            <p>
              <strong className="text-white">Website:</strong>{" "}
              https://foxdesk-ai.vercel.app
            </p>
            <p>
              <strong className="text-white">Support:</strong> Submit a request
              anytime via the{" "}
              <Link
                href="/#feedback"
                className="text-orange-400 hover:text-orange-300 underline"
              >
                Support / Feedback form
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
