import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";

export default function RefundPolicyPage() {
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
          <div className="flex items-center gap-2.5 text-amber-300 text-xs font-semibold uppercase tracking-wider">
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            FoxPet AI · Refund &amp; Cancellation Policy
          </div>
          <h1 className="text-3xl font-bold text-white">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="text-xs text-slate-300">
            Last updated: December 19, 2026
          </p>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              1. Digital Companion Unlocks &amp; VIP Passes
            </h2>
            <p>
              All FoxPet AI companion unlocks and VIP Passes are instant digital
              goods delivered directly to your account upon successful payment.
              Once unlocked and accessible on your account, purchases are
              generally non-refundable.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              2. Eligible Refund Cases
            </h2>
            <p>We issue a full refund if any of the following occur:</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-300">
              <li>
                <strong className="text-white">Duplicate Payment:</strong> You
                were charged more than once for the same companion or VIP Pass.
              </li>
              <li>
                <strong className="text-white">Failed Delivery:</strong> Payment
                was debited from your bank/UPI, but the companion or VIP Pass
                was not unlocked on your account.
              </li>
              <li>
                <strong className="text-white">Unauthorized Transaction:</strong>{" "}
                Verified unauthorized charges reported within 48 hours.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-slate-200">
            <h2 className="text-base font-semibold text-white">
              3. Refund Timeline &amp; How to Request
            </h2>
            <p>
              Approved refunds are processed via Razorpay back to your original
              payment method (UPI, Card, or Netbanking) within{" "}
              <strong className="text-white">5–7 business days</strong>. To
              request a refund, submit your Razorpay Payment ID (`pay_...`) and
              account email via the{" "}
              <Link
                href="/#feedback"
                className="text-orange-400 hover:text-orange-300 underline"
              >
                Support / Feedback form
              </Link>
              .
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
