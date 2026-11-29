import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyApiKey } from "@/lib/api-keys";
import { evaluateOrderRisk } from "@/lib/risk-engine";
import { getAdminClient } from "@/lib/supabase/admin";
import { memoryStore } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

// Strict CORS helper
function applyCors(res: NextResponse): NextResponse {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, x-api-key, Idempotency-Key, Authorization");
  // Strictly do NOT set Access-Control-Allow-Credentials
  return res;
}

export async function OPTIONS() {
  const res = new NextResponse(null, { status: 204 });
  return applyCors(res);
}

const ScoreRequestSchema = z.object({
  address: z.string().min(3, "Address is required"),
  pincode: z.string().min(6, "Valid 6-digit pincode is required"),
  phone: z.string().min(10, "Phone number is required"),
  cart_value: z.number().nonnegative().default(0),
  payment_method: z.string().default("COD"),
  customer_name: z.string().optional().default("Customer"),
  order_id: z.string().optional(),
  source_app: z.string().optional().default("api"),
  house_flat: z.string().optional(),
  street_area: z.string().optional(),
  landmark: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate x-api-key
    const rawApiKey = req.headers.get("x-api-key") || req.headers.get("authorization");
    if (!rawApiKey) {
      const errRes = NextResponse.json(
        { error: "Unauthorized", message: "Missing x-api-key header." },
        { status: 401 }
      );
      return applyCors(errRes);
    }

    const auth = await verifyApiKey(rawApiKey);
    if (!auth.valid || !auth.merchant) {
      const errRes = NextResponse.json(
        { error: "Unauthorized", message: auth.error || "Invalid or revoked API Key." },
        { status: 401 }
      );
      return applyCors(errRes);
    }

    const merchant = auth.merchant;
    const adminClient = getAdminClient();

    // 2. Check Atomic Rate Limit RPC
    let remainingRateLimit = 59;
    if (adminClient && merchant.key_id) {
      try {
        const { data: rateData, error: rateErr } = await adminClient.rpc(
          "check_and_increment_rate_limit",
          {
            p_key_id: merchant.key_id,
            p_limit: 60,
          }
        );

        if (!rateErr && rateData) {
          remainingRateLimit = rateData.remaining ?? 59;
          if (rateData.allowed === false) {
            const resetIn = rateData.reset_in_seconds || 60;
            const limitRes = NextResponse.json(
              {
                error: "Too Many Requests",
                message: `Rate limit of 60 requests/minute exceeded. Try again in ${resetIn} seconds.`,
              },
              {
                status: 429,
                headers: {
                  "Retry-After": String(resetIn),
                  "X-RateLimit-Remaining": "0",
                },
              }
            );
            return applyCors(limitRes);
          }
        }
      } catch (rateCatch) {
        console.warn("Rate limit check warning:", rateCatch);
      }
    }

    // 3. Check Idempotency-Key
    const idempotencyKey =
      req.headers.get("idempotency-key") || req.headers.get("Idempotency-Key") || null;

    if (idempotencyKey) {
      let existingOrder: any = null;
      if (adminClient) {
        try {
          const { data } = await adminClient
            .from("orders")
            .select("*")
            .eq("merchant_id", merchant.merchant_id)
            .eq("idempotency_key", idempotencyKey)
            .maybeSingle();

          if (data) existingOrder = data;
        } catch (idempErr) {
          console.warn("Idempotency lookup warning:", idempErr);
        }
      }

      // Check in-memory store if DB is offline or mock store is active
      if (!existingOrder) {
        existingOrder = memoryStore.getOrders().find(
          (o: any) =>
            o.idempotency_key === idempotencyKey &&
            (!o.merchant_id || o.merchant_id === merchant.merchant_id)
        );
      }

      if (existingOrder) {
        const replayRes = NextResponse.json({
          order_record_id: existingOrder.id,
          order_id: existingOrder.external_order_id || existingOrder.id,
          risk_score: existingOrder.risk_score,
          risk_level: existingOrder.risk_level,
          action:
            existingOrder.action_taken ||
            (existingOrder.risk_score >= merchant.lock_threshold
              ? "LOCK_COD"
              : existingOrder.risk_score >= merchant.nudge_threshold
              ? "NUDGE"
              : "ALLOW"),
          recommendation:
            existingOrder.action_taken === "LOCK_COD"
              ? "DISABLE_COD"
              : existingOrder.action_taken === "NUDGE"
              ? "PREPAID_VERIFICATION"
              : "ALLOW_COD",
          reasons: existingOrder.ai_reasons?.reasons || [existingOrder.ai_reasons?.explanation].filter(Boolean),
          flags: existingOrder.ai_reasons?.flags || existingOrder.ai_reasons?.risk_flags || [],
          upi_discount: merchant.upi_discount_amount,
          scoring_mode: existingOrder.scoring_mode || "hybrid_ai",
          latency_ms: existingOrder.latency_ms || 0,
          intervention_required: existingOrder.action_taken !== "ALLOW",
        });

        replayRes.headers.set("X-Idempotency-Replayed", "true");
        replayRes.headers.set("X-RateLimit-Remaining", String(remainingRateLimit));
        return applyCors(replayRes);
      }
    }

    // 4. Validate Request Body with Zod
    const rawBody = await req.json().catch(() => ({}));
    const parseResult = ScoreRequestSchema.safeParse(rawBody);

    if (!parseResult.success) {
      const errRes = NextResponse.json(
        {
          error: "Bad Request",
          message: "Validation failed for order fields.",
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
      return applyCors(errRes);
    }

    const body = parseResult.data;

    // 5. Execute Fail-Open Hybrid Risk Engine
    const evalResult = await evaluateOrderRisk({
      merchant_id: merchant.merchant_id,
      customer_name: body.customer_name,
      phone: body.phone,
      address: body.address,
      house_flat: body.house_flat,
      street_area: body.street_area,
      landmark: body.landmark,
      city: body.city,
      state: body.state,
      pincode: body.pincode,
      cart_value: body.cart_value,
      payment_method: body.payment_method,
      order_id: body.order_id,
      source_app: body.source_app,
      nudge_threshold: merchant.nudge_threshold,
      lock_threshold: merchant.lock_threshold,
      upi_discount_amount: merchant.upi_discount_amount,
    });

    const orderRecordId = crypto.randomUUID();

    // 6. Persist order in Supabase / memory store
    if (adminClient) {
      try {
        await adminClient.from("orders").insert([
          {
            id: orderRecordId,
            merchant_id: merchant.merchant_id,
            external_order_id: body.order_id || evalResult.order_id,
            source_app: body.source_app,
            idempotency_key: idempotencyKey,
            customer_name: body.customer_name,
            phone: body.phone,
            address: body.address,
            pincode: body.pincode,
            city: body.city || "Bengaluru",
            state: body.state || "Karnataka",
            cart_value: body.cart_value,
            initial_payment_method: body.payment_method.toUpperCase(),
            risk_score: evalResult.risk_score,
            risk_level: evalResult.risk_level,
            action_taken: evalResult.action,
            scoring_mode: evalResult.scoring_mode,
            ai_reasons: {
              reasons: evalResult.reasons,
              flags: evalResult.flags,
              telemetry: evalResult.telemetry,
            },
            latency_ms: evalResult.latency_ms,
            final_payment_method: body.payment_method.toUpperCase(),
            order_status: evalResult.action === "LOCK_COD" ? "FLAGGED" : "CONFIRMED",
            created_at: new Date().toISOString(),
          },
        ]);
      } catch (insertErr) {
        console.warn("Supabase order insert warning:", insertErr);
      }
    }

    // Cache in memoryStore for simulator and local consistency
    memoryStore.addOrder({
      id: orderRecordId,
      customer_name: body.customer_name,
      phone: body.phone,
      address: body.address,
      pincode: body.pincode,
      city: body.city || "Bengaluru",
      state: body.state || "Karnataka",
      cart_items: [],
      cart_value: body.cart_value,
      initial_payment_method: body.payment_method.toUpperCase(),
      risk_score: evalResult.risk_score,
      risk_level: evalResult.risk_level,
      ai_reasons: {
        address_quality: evalResult.risk_level === "HIGH" ? "POOR" : "GOOD",
        address_score: evalResult.telemetry.semantic_risk,
        explanation: evalResult.reasons.join(" "),
        risk_flags: evalResult.flags,
        rule_reasons: evalResult.reasons,
        is_fallback: evalResult.scoring_mode === "edge_fallback",
      },
      intervention_triggered: evalResult.intervention_required,
      final_payment_method: body.payment_method.toUpperCase() as any,
      order_status: evalResult.action === "LOCK_COD" ? "FLAGGED" : "CONFIRMED",
      idempotency_key: idempotencyKey,
      merchant_id: merchant.merchant_id,
      action_taken: evalResult.action,
      scoring_mode: evalResult.scoring_mode,
      created_at: new Date().toISOString(),
    } as any);

    const responsePayload = {
      order_record_id: orderRecordId,
      order_id: evalResult.order_id,
      risk_score: evalResult.risk_score,
      risk_level: evalResult.risk_level,
      action: evalResult.action,
      recommendation: evalResult.recommendation,
      reasons: evalResult.reasons,
      flags: evalResult.flags,
      upi_discount: evalResult.upi_discount,
      scoring_mode: evalResult.scoring_mode,
      latency_ms: evalResult.latency_ms,
      intervention_required: evalResult.intervention_required,
    };

    const res = NextResponse.json(responsePayload, { status: 200 });
    res.headers.set("X-RateLimit-Remaining", String(remainingRateLimit));
    return applyCors(res);
  } catch (err: any) {
    console.error("Score endpoint internal error:", err);
    const errRes = NextResponse.json(
      { error: "Internal Server Error", message: err.message },
      { status: 500 }
    );
    return applyCors(errRes);
  }
}
