import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature, VIP_PLANS } from "@/lib/razorpay";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          notes?: Record<string, string>;
        };
      };
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (
    payload.event !== "payment.captured" &&
    payload.event !== "order.paid"
  ) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const payment = payload.payload?.payment?.entity;
  const orderId = payment?.order_id?.trim();
  const paymentId = payment?.id?.trim();
  if (!orderId || !paymentId) {
    return NextResponse.json({ ok: true, missingOrder: true });
  }

  const { data: orderRow } = await admin
    .from("payment_orders")
    .select("id, user_id, item_type, pet_id, status")
    .eq("razorpay_order_id", orderId)
    .maybeSingle();

  if (!orderRow || orderRow.status === "paid") {
    return NextResponse.json({ ok: true });
  }

  await admin
    .from("payment_orders")
    .update({
      status: "paid",
      razorpay_payment_id: paymentId,
      paid_at: new Date().toISOString(),
    })
    .eq("id", orderRow.id);

  if (orderRow.item_type === "pet" && orderRow.pet_id) {
    await admin.from("user_unlocked_pets").upsert(
      {
        user_id: orderRow.user_id,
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
        user_id: orderRow.user_id,
        plan: orderRow.item_type,
        status: "active",
        current_period_end: periodEnd,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
  }

  return NextResponse.json({ ok: true });
}
