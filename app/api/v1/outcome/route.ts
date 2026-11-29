import { NextRequest, NextResponse } from "next/server";
import { updateOrderOutcome, recordLifecycleEvent } from "@/lib/supabase/server";
import { memoryStore } from "@/lib/supabase/store";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";

export const dynamic = "force-dynamic";

// Strict CORS helper for local file:// and cross-origin outcome reporting
// Requirement 4: Access-Control-Allow-Origin: *, Methods: POST, OPTIONS, Headers: Content-Type, x-api-key, NO Credentials
function applyCors(res: NextResponse): NextResponse {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, x-api-key, Authorization, x-rto-public-key");
  // Strictly do NOT set Access-Control-Allow-Credentials to avoid browser CORS rejection with wildcard origin
  return res;
}

export async function OPTIONS() {
  const res = new NextResponse(null, { status: 204 });
  return applyCors(res);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));

    const orderId = body.order_id || body.orderId || body.id;
    if (!orderId) {
      const errRes = NextResponse.json(
        { error: "Bad Request", message: "Field 'order_id' is required to report checkout outcome." },
        { status: 400 }
      );
      return applyCors(errRes);
    }

    const outcome = (body.outcome || body.action || body.event || "").toUpperCase();
    const storeId = body.store_id || body.storeId;

    let finalPaymentMethod = body.final_payment_method || body.finalPaymentMethod;
    let orderStatus = "CONFIRMED";

    if (
      outcome === "SWITCH_TO_UPI" ||
      outcome === "CONVERT_TO_UPI" ||
      outcome === "UPI_CONVERTED" ||
      outcome === "UPI" ||
      (finalPaymentMethod && finalPaymentMethod.toUpperCase().includes("UPI")) ||
      (finalPaymentMethod && finalPaymentMethod.toUpperCase().includes("PREPAID"))
    ) {
      finalPaymentMethod = "PREPAID_CONVERTED";
      orderStatus = "CONFIRMED";
    } else if (outcome === "ADDRESS_CONFIRMED" || outcome === "CONFIRM_ADDRESS") {
      orderStatus = "CONFIRMED";
      if (!finalPaymentMethod) finalPaymentMethod = "COD";
    } else if (outcome === "CANCELLED" || outcome === "REJECTED") {
      orderStatus = "BLOCKED";
    } else if (!finalPaymentMethod) {
      finalPaymentMethod = "COD";
    }

    // Update order in Supabase and cache
    const updated = await updateOrderOutcome(orderId, {
      final_payment_method: finalPaymentMethod,
      order_status: orderStatus,
      address_confirmed: outcome === "ADDRESS_CONFIRMED",
    });

    // Record lifecycle event
    await recordLifecycleEvent({
      store_id: storeId || "10000000-0000-0000-0000-00000003",
      order_id: orderId,
      event_type: finalPaymentMethod === "PREPAID_CONVERTED" ? "order.prepaid_converted" : "order.updated",
      description: `Shopper triggered outcome: ${outcome} (payment: ${finalPaymentMethod})`,
      metadata: {
        outcome,
        final_payment_method: finalPaymentMethod,
        order_status: orderStatus,
      },
    }).catch(() => {});

    // Dispatch outbound webhook if store configured
    if (storeId) {
      dispatchWebhookEvent({
        storeId,
        eventType: "order.prepaid_converted",
        payload: {
          order_id: orderId,
          final_payment_method: finalPaymentMethod,
          order_status: orderStatus,
          outcome,
        },
      }).catch(() => {});
    }

    const res = NextResponse.json({
      success: true,
      order_id: orderId,
      outcome,
      final_payment_method: finalPaymentMethod,
      order_status: orderStatus,
      updated_at: new Date().toISOString(),
    });

    return applyCors(res);
  } catch (err: any) {
    const errorRes = NextResponse.json(
      { error: "Outcome Processing Failed", message: err.message },
      { status: 500 }
    );
    return applyCors(errorRes);
  }
}
