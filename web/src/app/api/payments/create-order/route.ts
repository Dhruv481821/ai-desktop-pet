import { NextResponse } from "next/server";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  VIP_PLANS,
} from "@/lib/razorpay";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface CreateOrderBody {
  itemType?:
    | "pet"
    | "vip_monthly"
    | "vip_yearly"
    | "special_vip_monthly"
    | "special_vip_yearly";
  petId?: string;
}

export async function POST(request: Request) {
  if (!isRazorpayConfigured() || !isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        code: "PAYMENT_NOT_CONFIGURED",
        error:
          "Razorpay keys or SUPABASE_SERVICE_ROLE_KEY are not configured yet.",
      },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Database client unavailable." },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json(
      { error: "Please sign in before purchasing." },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`pay-order:${user.id}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many order attempts. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const body = (await request.json().catch(() => ({}))) as CreateOrderBody;
  const itemType = body.itemType;

  if (
    itemType !== "pet" &&
    itemType !== "vip_monthly" &&
    itemType !== "vip_yearly" &&
    itemType !== "special_vip_monthly" &&
    itemType !== "special_vip_yearly"
  ) {
    return NextResponse.json(
      { error: "Invalid itemType." },
      { status: 400 }
    );
  }

  let amountInr = 0;
  let itemName = "";
  let petId: string | null = null;

  if (itemType === "pet") {
    if (!body.petId || typeof body.petId !== "string") {
      return NextResponse.json(
        { error: "petId is required." },
        { status: 400 }
      );
    }

    const { data: dbPet } = await admin
      .from("pet_catalog")
      .select("id, name, price_inr, is_free, is_active")
      .eq("id", body.petId)
      .maybeSingle();

    const fallbackPet = FALLBACK_PET_CATALOG.find((p) => p.id === body.petId);
    const pet =
      dbPet && dbPet.is_active
        ? dbPet
        : fallbackPet
          ? {
              id: fallbackPet.id,
              name: fallbackPet.name,
              price_inr: fallbackPet.price_inr,
              is_free: fallbackPet.is_free,
              is_active: true,
            }
          : null;

    if (!pet) {
      return NextResponse.json({ error: "Pet not found." }, { status: 404 });
    }
    if (pet.is_free || pet.price_inr <= 0) {
      return NextResponse.json(
        { error: "This pet is already free." },
        { status: 400 }
      );
    }

    const { data: existing } = await admin
      .from("user_unlocked_pets")
      .select("id")
      .eq("user_id", user.id)
      .eq("pet_id", pet.id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        { error: "You already own this pet." },
        { status: 409 }
      );
    }

    petId = pet.id;
    amountInr = pet.price_inr;
    itemName = pet.name;
  } else {
    const plan = VIP_PLANS[itemType];
    amountInr = plan.amountInr;
    itemName = plan.name;
  }

  const amountPaise = amountInr * 100;
  const receipt = `fd_${Date.now()}_${user.id.slice(0, 6)}`;

  try {
    const order = await createRazorpayOrder({
      amountPaise,
      receipt,
      notes: {
        user_id: user.id,
        item_type: itemType,
        pet_id: petId ?? "",
      },
    });

    const { error: insertError } = await admin.from("payment_orders").insert({
      user_id: user.id,
      razorpay_order_id: order.id,
      item_type: itemType,
      pet_id: petId,
      amount_paise: amountPaise,
      currency: "INR",
      status: "created",
    });

    if (insertError) {
      return NextResponse.json(
        { error: "Could not record payment order." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      itemName,
      userEmail: user.email,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Order failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
