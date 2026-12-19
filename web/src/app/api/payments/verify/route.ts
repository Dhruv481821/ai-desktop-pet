import { NextResponse } from "next/server";
import { sendPaymentReceiptEmail } from "@/lib/email";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { checkRateLimit } from "@/lib/rateLimit";
import { verifyRazorpaySignature, VIP_PLANS } from "@/lib/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface VerifyPaymentBody {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Payment verification unavailable." },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`pay-verify:${user.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const body = (await request.json().catch(() => ({}))) as VerifyPaymentBody;
  const orderId = body.razorpay_order_id?.trim();
  const paymentId = body.razorpay_payment_id?.trim();
  const signature = body.razorpay_signature?.trim();

  if (!orderId || !paymentId || !signature) {
    return NextResponse.json(
      { error: "Missing payment verification fields." },
      { status: 400 }
    );
  }

  const isValid = verifyRazorpaySignature({
    orderId,
    paymentId,
    signature,
  });

  if (!isValid) {
    return NextResponse.json(
      { error: "Invalid payment signature." },
      { status: 400 }
    );
  }

  const { data: orderRow, error: orderErr } = await admin
    .from("payment_orders")
    .select("id, user_id, item_type, pet_id, amount_inr, status")
    .eq("razorpay_order_id", orderId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (orderErr || !orderRow) {
    return NextResponse.json(
      { error: "Order not found for user." },
      { status: 404 }
    );
  }

  if (orderRow.status === "paid") {
    return NextResponse.json({ ok: true, alreadyProcessed: true });
  }

  const { data: updatedOrder } = await admin
    .from("payment_orders")
    .update({
      status: "paid",
      razorpay_payment_id: paymentId,
      paid_at: new Date().toISOString(),
    })
    .eq("id", orderRow.id)
    .neq("status", "paid")
    .select("id")
    .maybeSingle();

  if (!updatedOrder) {
    return NextResponse.json({ ok: true, alreadyProcessed: true });
  }

  if (orderRow.item_type === "pet" && orderRow.pet_id) {
    await admin.from("user_unlocked_pets").upsert(
      {
        user_id: user.id,
        pet_id: orderRow.pet_id,
        unlock_source: "purchase",
        payment_ref: paymentId,
      },
      { onConflict: "user_id,pet_id" }
    );
  } else if (
    orderRow.item_type === "vip_monthly" ||
    orderRow.item_type === "vip_yearly" ||
    orderRow.item_type === "special_vip_monthly" ||
    orderRow.item_type === "special_vip_yearly"
  ) {
    const planKey = orderRow.item_type as keyof typeof VIP_PLANS;
    const plan = VIP_PLANS[planKey];
    const periodEnd = new Date(
      Date.now() + plan.durationDays * 24 * 60 * 60 * 1000
    ).toISOString();

    await admin.from("subscriptions").upsert(
      {
        user_id: user.id,
        plan: orderRow.item_type,
        status: "active",
        current_period_end: periodEnd,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  }

  if (user.email) {
    const itemName =
      orderRow.item_type === "pet" && orderRow.pet_id
        ? FALLBACK_PET_CATALOG.find((p) => p.id === orderRow.pet_id)?.name ??
          orderRow.pet_id
        : VIP_PLANS[orderRow.item_type as keyof typeof VIP_PLANS]?.name ??
          "VIP Pass";
    void sendPaymentReceiptEmail({
      to: user.email,
      itemName,
      paymentId,
      amountInr:
        typeof orderRow.amount_inr === "number" ? orderRow.amount_inr : null,
    });
  }

  return NextResponse.json({
    ok: true,
    itemType: orderRow.item_type,
    petId: orderRow.pet_id,
  });
}
