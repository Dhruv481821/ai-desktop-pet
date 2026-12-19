import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function TermsPage() {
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
          <div className="flex items-center gap-2.5 text-orange-300 text-xs font-semibold uppercase tracking-wider">
            <FileText className="w-4 h-4" aria-hidden="true" />
            FoxPet AI · Terms &amp; Conditions
          </div>
          <h1 className="text-3xl font-bold text-white">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs text-slate-300">
            Last updated: December 19, 2026
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              1. Use of FoxPet AI &amp; Eligibility
            </h2>
            <p>
              FoxPet AI (foxpetai) is a productivity companion for Windows
              10/11, Android, and Web. You must be at least 13 years old (or
              have parental/guardian consent) to create an account and agree to
              use the app lawfully on devices you own or are authorized to use.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              2. Transparent Pricing &amp; No Hidden Fees
            </h2>
            <p>
              Three starter companions (Fox, Tabby Kitten, Owl Bot) are free.
              All paid companions and VIP Passes display their exact total price
              in INR before checkout. There are no hidden charges, forced
              add-ons, or surprise recurring fees. Payments are processed
              securely via Razorpay, and digital goods are governed by our{" "}
              <Link
                href="/refund-policy"
                className="text-orange-400 hover:text-orange-300 underline"
              >
                Refund &amp; Cancellation Policy
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              3. Fonts, Icons &amp; Artwork Licensing
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong className="text-white">Fonts:</strong> Geist and Geist
                Mono are loaded via Google Fonts / Next.js under the SIL Open
                Font License 1.1.
              </li>
              <li>
                <strong className="text-white">Icons:</strong> UI icons are
                provided by Lucide Icons under the ISC License.
              </li>
              <li>
                <strong className="text-white">Companion Artwork:</strong> All
                FoxPet AI character illustrations and UI assets are original or
                licensed exclusively for FoxPet AI; redistribution or commercial
                resale outside the app is prohibited.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              4. Third-Party Services &amp; Disclaimer
            </h2>
            <p>
              AI screen insights depend on your Google Gemini API key and are
              subject to Google&apos;s API terms. FoxPet AI is provided &quot;as
              is&quot; without guarantees of uninterrupted availability.
            </p>
          </section>

          <section className="space-y-1 text-xs leading-relaxed text-slate-300 border-t border-white/10 pt-4">
            <h2 className="text-sm font-semibold text-white">
              Business Details
            </h2>
            <p>
              <strong className="text-white">Business Name:</strong> FoxPet AI
              (Proprietor: Dhruv Sharma, India)
            </p>
            <p>
              <strong className="text-white">Website:</strong>{" "}
              https://foxdesk-ai.vercel.app
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
