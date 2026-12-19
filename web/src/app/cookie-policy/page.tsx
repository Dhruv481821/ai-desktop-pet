import Link from "next/link";
import { ArrowLeft, Cookie } from "lucide-react";

export default function CookiePolicyPage() {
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
          <div className="flex items-center gap-2.5 text-sky-300 text-xs font-semibold uppercase tracking-wider">
            <Cookie className="w-4 h-4" aria-hidden="true" />
            FoxPet AI · Cookie Policy
          </div>
          <h1 className="text-3xl font-bold text-white">Cookie Policy</h1>
          <p className="text-xs text-slate-300">
            Last updated: December 19, 2026
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              1. How We Use Cookies
            </h2>
            <p>
              FoxPet AI uses only strictly necessary cookies and local browser
              storage to keep you signed in, remember your active companion, and
              store your cookie consent choice. We{" "}
              <strong className="text-white">do not</strong> use advertising,
              retargeting, or third-party behavioral tracking cookies.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              2. Cookies &amp; Storage We Set
            </h2>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong className="text-white">Supabase Session (`sb-*`):</strong>{" "}
                Essential authentication cookies to keep your account signed in
                securely.
              </li>
              <li>
                <strong className="text-white">
                  `foxpet_cookie_consent`:
                </strong>{" "}
                Stores your choice (`all` or `essential`) so we do not repeatedly
                prompt you.
              </li>
              <li>
                <strong className="text-white">
                  Local/Session Preferences:
                </strong>{" "}
                Timer settings, pre-loader boot flag, and APK version check.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              3. Managing Cookies
            </h2>
            <p>
              You can clear or block cookies anytime in your browser settings.
              Note that blocking essential authentication cookies will prevent
              signing in to your FoxPet AI account.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
