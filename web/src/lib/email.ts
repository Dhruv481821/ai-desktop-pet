export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
}

/**
 * Lightweight Resend REST email sender.
 * Gracefully no-ops if RESEND_API_KEY is not configured yet.
 */
export async function sendTransactionalEmail(
  input: SendEmailInput
): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !input.to) return false;

  const from =
    process.env.EMAIL_FROM || "FoxPet AI <onboarding@resend.dev>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendPaymentReceiptEmail(params: {
  to: string;
  itemName: string;
  paymentId: string;
  amountInr?: number | null;
}) {
  const amountLine =
    typeof params.amountInr === "number" && params.amountInr > 0
      ? `<li><strong>Amount Paid:</strong> ₹${params.amountInr} INR</li>`
      : "";

  return sendTransactionalEmail({
    to: params.to,
    subject: `FoxPet AI Receipt: ${params.itemName} Unlocked!`,
    html: `
      <div style="font-family:sans-serif;background:#090d1a;color:#f1f5f9;padding:24px;border-radius:12px;">
        <h2 style="color:#fb923c;margin-top:0;">FoxPet AI · Payment Receipt</h2>
        <p>Thank you for supporting FoxPet AI! Your unlock is now active on your account.</p>
        <ul>
          <li><strong>Item:</strong> ${params.itemName}</li>
          ${amountLine}
          <li><strong>Payment ID:</strong> ${params.paymentId}</li>
        </ul>
        <p><a href="https://foxdesk-ai.vercel.app/profile" style="color:#fb923c;">Open Your FoxPet AI Profile →</a></p>
        <hr style="border-color:rgba(255,255,255,0.12);margin:20px 0;" />
        <p style="font-size:12px;color:#94a3b8;">
          FoxPet AI · Dhruv Sharma, India ·
          <a href="https://foxdesk-ai.vercel.app/unsubscribe" style="color:#94a3b8;">Unsubscribe from optional emails</a>
        </p>
      </div>
    `,
  });
}

export async function sendWelcomeEmail(params: {
  to: string;
  optedOut?: boolean;
}) {
  if (params.optedOut) return false;
  return sendTransactionalEmail({
    to: params.to,
    subject: "Welcome to FoxPet AI — Your 3D Focus Companion Awaits!",
    html: `
      <div style="font-family:sans-serif;background:#090d1a;color:#f1f5f9;padding:24px;border-radius:12px;">
        <h2 style="color:#fb923c;margin-top:0;">Welcome to FoxPet AI 🦊</h2>
        <p>Your account is ready! Start a 25-min Focus Session, join a Study Room with friends, or claim your First-100 Launch Offer pet.</p>
        <p><a href="https://foxdesk-ai.vercel.app/focus" style="color:#fb923c;">Start Focusing Now →</a></p>
        <hr style="border-color:rgba(255,255,255,0.12);margin:20px 0;" />
        <p style="font-size:12px;color:#94a3b8;">
          FoxPet AI · Dhruv Sharma, India ·
          <a href="https://foxdesk-ai.vercel.app/unsubscribe" style="color:#94a3b8;">Unsubscribe</a>
        </p>
      </div>
    `,
  });
}
