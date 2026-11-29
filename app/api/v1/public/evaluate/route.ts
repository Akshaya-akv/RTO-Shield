import { NextRequest, NextResponse } from "next/server";
import { evaluateUniversalRisk } from "@/lib/risk-engine";
import { insertOrder, getStore } from "@/lib/supabase/server";
import { memoryStore } from "@/lib/supabase/store";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";

export const dynamic = "force-dynamic";

// CORS Headers helper
function setCorsHeaders(res: NextResponse) {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, x-rto-public-key, Authorization");
  return res;
}

export async function OPTIONS() {
  const res = new NextResponse(null, { status: 204 });
  return setCorsHeaders(res);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const storeId = body.store_id || body.storeId;

    if (!storeId) {
      return setCorsHeaders(
        NextResponse.json(
          { error: "storeId is required for public storefront evaluations." },
          { status: 400 }
        )
      );
    }

    const store = (await getStore(storeId)) || memoryStore.getStoreById(storeId);
    if (!store) {
      return setCorsHeaders(
        NextResponse.json(
          { error: `Store ID '${storeId}' was not recognized.` },
          { status: 404 }
        )
      );
    }

    const customerName = body.customer_name || body.customerName || "Customer";
    const phone = body.phone || "";
    if (!phone) {
      return setCorsHeaders(
        NextResponse.json({ error: "Customer phone number is required." }, { status: 400 })
      );
    }

    const houseFlat = body.house_flat || body.houseFlat || "";
    const streetArea = body.street_area || body.streetArea || body.address || "";
    const landmark = body.landmark || "";
    const city = body.city || "Bengaluru";
    const state = body.state || "Karnataka";
    const pincode = String(body.pincode || "");
    const paymentMethod = (body.payment_method || body.paymentMethod || "COD").toUpperCase();
    const cartItems = body.cart_items || body.cartItems || [];
    const cartValue = Number(body.cart_value || body.cartValue || 0);
    const orderId = body.order_id || body.orderId || `ord_${crypto.randomUUID().slice(0, 8)}`;

    const assessment = await evaluateUniversalRisk({
      orderId,
      customerName,
      phone,
      houseFlat,
      streetArea,
      landmark,
      city,
      state,
      pincode,
      paymentMethod,
      cartItems,
      cartValue,
      storeId,
      isSandbox: store.is_sandbox,
    });

    // Save order
    await insertOrder({
      id: orderId,
      customer_name: customerName,
      phone,
      address: [houseFlat, streetArea, landmark].filter(Boolean).join(", "),
      pincode,
      city,
      state,
      cart_items: cartItems,
      cart_value: cartValue,
      initial_payment_method: paymentMethod,
      risk_score: assessment.risk_score,
      risk_level: assessment.risk_level,
      ai_reasons: {
        address_quality: assessment.telemetry.address_quality,
        address_score: assessment.telemetry.ai_score,
        explanation: assessment.explanation,
        risk_flags: assessment.risk_flags,
        rule_reasons: assessment.telemetry.rule_reasons,
        is_fallback: assessment.telemetry.is_ai_fallback,
      },
      intervention_triggered: assessment.intervention_required,
      final_payment_method: paymentMethod as any,
      order_status: assessment.risk_level === "HIGH" ? "FLAGGED" : "CONFIRMED",
      created_at: assessment.evaluated_at,
    });

    dispatchWebhookEvent({
      storeId,
      eventType: "order.evaluated",
      payload: {
        order_id: orderId,
        risk_score: assessment.risk_score,
        risk_level: assessment.risk_level,
        recommendation: assessment.recommendation,
      },
    }).catch(() => {});

    return setCorsHeaders(
      NextResponse.json({
        order_id: assessment.order_id,
        risk_score: assessment.risk_score,
        risk_level: assessment.risk_level,
        recommendation: assessment.recommendation,
        risk_flags: assessment.risk_flags,
        explanation: assessment.explanation,
        intervention_required: assessment.intervention_required,
      })
    );
  } catch (err: any) {
    return setCorsHeaders(
      NextResponse.json({ error: "Public evaluation error", message: err.message }, { status: 500 })
    );
  }
}
