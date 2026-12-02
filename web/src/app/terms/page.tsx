import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

export default function TermsPage() {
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
          <div className="flex items-center gap-2.5 text-orange-300 text-xs font-semibold uppercase tracking-wider">
            <FileText className="w-4 h-4" />
            FoxPet AI · Terms &amp; Conditions
          </div>
          <h1 className="text-3xl font-bold text-white">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs text-slate-400">
            Last updated: December 2, 2026
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              1. Use of FoxPet AI
            </h2>
            <p>
              FoxPet AI (foxpetai) is a desktop productivity companion for
              Windows 10/11. By downloading the app or creating an account, you
              agree to use it lawfully and solely on devices you own or are
              authorized to monitor.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              2. Free Starter Pets &amp; Launch Offer
            </h2>
            <p>
              Three starter companions (Fox, Tabby Kitten, Owl Bot) are free.
              The First-100 Launch Offer grants 1 eligible Normal rarity pet per
              unique account on a first-come, first-served basis while slots
              remain.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              3. Paid Companions &amp; VIP Pass
            </h2>
            <p>
              Individual companion unlocks (Normal, Rare, Super Rare) and VIP
              All-Access Passes are digital goods tied to your FoxPet AI
              account. Prices are displayed in INR prior to checkout.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-300">
            <h2 className="text-base font-semibold text-white">
              4. Third-Party Services &amp; Disclaimer
            </h2>
            <p>
              AI screen insights depend on your Google Gemini API key and
              subject to Google&apos;s API rate limits and terms. FoxPet AI is
              provided &quot;as is&quot; without warranties of uninterrupted
              uptime.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
