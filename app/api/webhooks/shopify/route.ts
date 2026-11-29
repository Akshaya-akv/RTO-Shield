import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { evaluateUniversalRisk } from "@/lib/risk-engine";
import { insertOrder } from "@/lib/supabase/server";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const hmacHeader = req.headers.get("x-shopify-hmac-sha256");
    const shopifySecret = process.env.SHOPIFY_WEBHOOK_SECRET || "shopify_test_secret";

    // Verify HMAC if header provided
    if (hmacHeader) {
      const generatedHmac = crypto.createHmac("sha256", shopifySecret).update(rawBody, "utf8").digest("base64");
      if (generatedHmac !== hmacHeader && process.env.NODE_ENV === "production") {
        return NextResponse.json({ error: "Invalid Shopify webhook HMAC signature" }, { status: 401 });
      }
    }

    const payload = JSON.parse(rawBody);

    // Extract Shopify order schema
    const orderId = String(payload.id || payload.order_number || crypto.randomUUID().slice(0, 8));
    const customer = payload.customer || {};
    const shippingAddress = payload.shipping_address || payload.billing_address || {};
    const customerName = `${shippingAddress.first_name || customer.first_name || "Customer"} ${
      shippingAddress.last_name || customer.last_name || ""
    }`.trim();
    const phone = shippingAddress.phone || customer.phone || payload.phone || "9876543210";
    const address = `${shippingAddress.address1 || ""} ${shippingAddress.address2 || ""}`.trim();
    const city = shippingAddress.city || "Bengaluru";
    const state = shippingAddress.province || shippingAddress.state || "Karnataka";
    const pincode = String(shippingAddress.zip || "560103");
    const paymentGateway = (payload.gateway || payload.payment_gateway_names?.[0] || "cod").toLowerCase();
    const paymentMethod = paymentGateway.includes("cod") || paymentGateway.includes("cash") ? "COD" : "PREPAID";
    const totalPrice = parseFloat(payload.total_price || payload.current_total_price || "0");

    // Evaluate Risk
    const assessment = await evaluateUniversalRisk({
      orderId,
      customerName,
      phone,
      houseFlat: shippingAddress.address2 || "",
      streetArea: shippingAddress.address1 || address,
      city,
      state,
      pincode,
      paymentMethod,
      cartItems: (payload.line_items || []).map((item: any) => ({
        id: String(item.id),
        name: item.title || item.name,
        price: parseFloat(item.price || "0"),
        quantity: item.quantity || 1,
      })),
      cartValue: totalPrice,
      currency: payload.currency || "INR",
    });

    // Save order
    await insertOrder({
      id: orderId,
      customer_name: customerName,
      phone,
      address,
      pincode,
      city,
      state,
      cart_items: [],
      cart_value: totalPrice,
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
      created_at: new Date().toISOString(),
    });

    // Dispatch webhook
    dispatchWebhookEvent({
      storeId: "10000000-0000-0000-0000-000000000001",
      eventType: "order.evaluated",
      payload: {
        order_id: orderId,
        platform: "SHOPIFY",
        risk_score: assessment.risk_score,
        risk_level: assessment.risk_level,
        recommendation: assessment.recommendation,
      },
    }).catch(() => {});

    return NextResponse.json({
      received: true,
      order_id: orderId,
      risk_score: assessment.risk_score,
      risk_level: assessment.risk_level,
      recommendation: assessment.recommendation,
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Webhook processing failure", message: err.message }, { status: 500 });
  }
}
