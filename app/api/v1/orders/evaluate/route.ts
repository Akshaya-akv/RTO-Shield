import { NextRequest, NextResponse } from "next/server";
import { validateApiKey, extractApiKeyFromRequest } from "@/lib/auth/keys";
import { evaluateUniversalRisk } from "@/lib/risk-engine";
import { insertOrder } from "@/lib/supabase/server";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate API Key
    const rawKey = extractApiKeyFromRequest(req);
    if (!rawKey) {
      return NextResponse.json(
        {
          error: "Unauthorized",
          message: "Missing API Key. Provide 'Authorization: Bearer <API_KEY>' or 'x-api-key: <API_KEY>' header.",
          code: "AUTH_KEY_REQUIRED",
        },
        { status: 401 }
      );
    }

    const authResult = await validateApiKey(rawKey);
    if (!authResult.valid || !authResult.keyRecord) {
      return NextResponse.json(
        {
          error: "Forbidden",
          message: authResult.error || "Invalid or revoked API Key.",
          code: "AUTH_KEY_INVALID",
        },
        { status: 403 }
      );
    }

    const { keyRecord, store } = authResult;
    const body = await req.json();

    // 2. Normalize and validate input fields
    const customerName = body.customer_name || body.customerName || body.name || "Customer";
    const phone = body.phone || body.telephone || body.mobile || "";
    if (!phone) {
      return NextResponse.json(
        {
          error: "Bad Request",
          message: "Field 'phone' is required for recipient fulfillment risk evaluation.",
          code: "VALIDATION_ERROR",
        },
        { status: 400 }
      );
    }

    const houseFlat = body.house_flat || body.houseFlat || body.flat || body.premise || "";
    const streetArea =
      body.street_area ||
      body.streetArea ||
      body.address1 ||
      body.address ||
      body.street ||
      "";
    const landmark = body.landmark || body.address2 || "";
    const city = body.city || "Bengaluru";
    const state = body.state || body.province || "Karnataka";
    const pincode = String(body.pincode || body.postal_code || body.zip || "");
    const paymentMethod = (body.payment_method || body.paymentMethod || "COD").toUpperCase();
    const cartItems = body.cart_items || body.cartItems || body.items || [];
    const cartValue = Number(body.cart_value || body.cartValue || body.amount || body.total_price || 0);

    const orderId = body.order_id || body.orderId || body.id || `ord_${crypto.randomUUID().slice(0, 10)}`;

    // Optional merchant custom thresholds
    const customThresholdHeader = req.headers.get("x-risk-threshold");
    const customThreshold = customThresholdHeader ? parseInt(customThresholdHeader, 10) : undefined;

    // 3. Central Risk Engine Evaluation
    const assessment = await evaluateUniversalRisk(
      {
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
        storeId: keyRecord.store_id,
        organizationId: keyRecord.organization_id,
        isSandbox: keyRecord.environment === "sandbox",
      },
      {
        customThreshold: isNaN(customThreshold as number) ? undefined : customThreshold,
      }
    );

    // 4. Record order into store database
    const orderRecord = await insertOrder({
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

    // 5. Fire Outbound Webhooks Asynchronously
    dispatchWebhookEvent({
      storeId: keyRecord.store_id,
      eventType: "order.evaluated",
      payload: {
        order_id: orderId,
        risk_score: assessment.risk_score,
        risk_level: assessment.risk_level,
        recommendation: assessment.recommendation,
        risk_flags: assessment.risk_flags,
      },
    }).catch(() => {});

    if (assessment.risk_level === "HIGH") {
      dispatchWebhookEvent({
        storeId: keyRecord.store_id,
        eventType: "order.high_risk",
        payload: {
          order_id: orderId,
          risk_score: assessment.risk_score,
          flags: assessment.risk_flags,
          explanation: assessment.explanation,
        },
      }).catch(() => {});
    }

    // 6. Return standardized response (Section 5 specification)
    return NextResponse.json({
      order_id: assessment.order_id,
      risk_score: assessment.risk_score,
      risk_level: assessment.risk_level,
      risk_flags: assessment.risk_flags,
      recommendation: assessment.recommendation,
      explanation: assessment.explanation,
      intervention_required: assessment.intervention_required,
      threshold_used: assessment.threshold_used,
      scoring_mode: assessment.scoring_mode,
      evaluated_at: assessment.evaluated_at,
      store: {
        id: store?.id || keyRecord.store_id,
        name: store?.name || "Connected Store",
        environment: keyRecord.environment,
      },
      telemetry: assessment.telemetry,
    });
  } catch (err: any) {
    console.error("API v1 Order evaluation failure:", err);
    return NextResponse.json(
      {
        error: "Internal Server Error",
        message: err.message || "Failed to complete risk evaluation",
        code: "EVALUATION_FAILED",
      },
      { status: 500 }
    );
  }
}
