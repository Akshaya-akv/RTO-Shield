import { NextRequest, NextResponse } from "next/server";
import { evaluateUniversalRisk } from "@/lib/risk-engine";
import { insertOrder, getStore } from "@/lib/supabase/server";
import { memoryStore } from "@/lib/supabase/store";
import { validateApiKey, extractApiKeyFromRequest } from "@/lib/auth/keys";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";

export const dynamic = "force-dynamic";

// Strict CORS helper for local file:// and cross-origin checkout safety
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
    const rawKey = extractApiKeyFromRequest(req);
    let storeId: string | undefined = undefined;
    let organizationId: string | undefined = undefined;
    let isSandbox = true;

    // Authenticate if key provided, otherwise allow graceful standalone execution
    if (rawKey) {
      const authResult = await validateApiKey(rawKey);
      if (authResult.valid && authResult.keyRecord) {
        storeId = authResult.keyRecord.store_id;
        organizationId = authResult.keyRecord.organization_id;
        isSandbox = authResult.keyRecord.environment === "sandbox";
      }
    }

    const body = await req.json().catch(() => ({}));
    if (body.store_id || body.storeId) {
      storeId = body.store_id || body.storeId;
    }

    const customerName = body.customer_name || body.customerName || body.name || "Customer";
    const phone = body.phone || body.telephone || body.mobile || "";

    if (!phone) {
      const errRes = NextResponse.json(
        { error: "Bad Request", message: "Customer phone number is required for risk assessment." },
        { status: 400 }
      );
      return applyCors(errRes);
    }

    const houseFlat = body.house_flat || body.houseFlat || body.flat || "";
    const streetArea = body.street_area || body.streetArea || body.address || body.street || "";
    const landmark = body.landmark || "";
    const city = body.city || "Bengaluru";
    const state = body.state || "Karnataka";
    const pincode = String(body.pincode || body.postal_code || body.zip || "");
    const paymentMethod = (body.payment_method || body.paymentMethod || "COD").toUpperCase();
    const cartItems = body.cart_items || body.cartItems || [];
    const cartValue = Number(body.cart_value || body.cartValue || body.amount || 0);
    const orderId = body.order_id || body.orderId || `ord_${crypto.randomUUID().slice(0, 10)}`;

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
      organizationId,
      isSandbox,
    });

    // Record order in database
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

    if (storeId) {
      dispatchWebhookEvent({
        storeId,
        eventType: "order.evaluated",
        payload: {
          order_id: orderId,
          risk_score: assessment.risk_score,
          risk_level: assessment.risk_level,
          recommendation: assessment.recommendation,
          scoring_mode: assessment.scoring_mode,
        },
      }).catch(() => {});
    }

    const successRes = NextResponse.json({
      order_id: assessment.order_id,
      risk_score: assessment.risk_score,
      risk_level: assessment.risk_level,
      risk_flags: assessment.risk_flags,
      recommendation: assessment.recommendation,
      explanation: assessment.explanation,
      intervention_required: assessment.intervention_required,
      scoring_mode: assessment.scoring_mode,
      evaluated_at: assessment.evaluated_at,
      telemetry: assessment.telemetry,
    });

    return applyCors(successRes);
  } catch (err: any) {
    const errorRes = NextResponse.json(
      { error: "Internal Evaluation Error", message: err.message },
      { status: 500 }
    );
    return applyCors(errorRes);
  }
}
