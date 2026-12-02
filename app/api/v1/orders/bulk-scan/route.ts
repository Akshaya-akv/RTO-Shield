import { NextRequest, NextResponse } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { evaluateBatchOrders, UniversalOrderInput } from "@/lib/risk-engine";
import { getAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { memoryStore } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

function applyCors(res: NextResponse): NextResponse {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, x-api-key, Authorization");
  return res;
}

export async function OPTIONS() {
  const res = new NextResponse(null, { status: 204 });
  return applyCors(res);
}

function parseCsvToOrders(csvText: string): UniversalOrderInput[] {
  const lines = csvText.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/["']/g, ""));
  const nameIdx = headers.findIndex((h) => h.includes("name") || h.includes("customer"));
  const phoneIdx = headers.findIndex((h) => h.includes("phone") || h.includes("mobile") || h.includes("tel"));
  const streetIdx = headers.findIndex((h) => h.includes("street") || h.includes("address") || h.includes("area"));
  const houseIdx = headers.findIndex((h) => h.includes("house") || h.includes("flat") || h.includes("door"));
  const cityIdx = headers.findIndex((h) => h.includes("city"));
  const stateIdx = headers.findIndex((h) => h.includes("state") || h.includes("province"));
  const pinIdx = headers.findIndex((h) => h.includes("pin") || h.includes("postal") || h.includes("zip"));
  const payIdx = headers.findIndex((h) => h.includes("pay") || h.includes("method"));
  const valIdx = headers.findIndex((h) => h.includes("val") || h.includes("amount") || h.includes("price") || h.includes("total"));

  const orders: UniversalOrderInput[] = [];

  for (let i = 1; i < lines.length && orders.length < 15; i++) {
    // Basic CSV splitting respecting quotes
    const rawLine = lines[i];
    const cols = rawLine.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map((c) => c.trim().replace(/^["']|["']$/g, ""));

    const customerName = nameIdx !== -1 && cols[nameIdx] ? cols[nameIdx] : `Customer ${i}`;
    const phone = phoneIdx !== -1 && cols[phoneIdx] ? cols[phoneIdx] : "9876543210";
    const houseFlat = houseIdx !== -1 && cols[houseIdx] ? cols[houseIdx] : "";
    const streetArea = streetIdx !== -1 && cols[streetIdx] ? cols[streetIdx] : (cols[1] || "Main Road");
    const city = cityIdx !== -1 && cols[cityIdx] ? cols[cityIdx] : "Bengaluru";
    const state = stateIdx !== -1 && cols[stateIdx] ? cols[stateIdx] : "Karnataka";
    const pincode = pinIdx !== -1 && cols[pinIdx] ? cols[pinIdx] : "560001";
    const paymentMethod = payIdx !== -1 && cols[payIdx] ? cols[payIdx].toUpperCase() : "COD";
    const cartValue = valIdx !== -1 && cols[valIdx] ? parseFloat(cols[valIdx].replace(/[^0-9.]/g, "")) || 1499 : 1499;

    orders.push({
      orderId: `bulk_csv_${Date.now()}_${i}`,
      customerName,
      phone,
      houseFlat,
      streetArea,
      city,
      state,
      pincode,
      paymentMethod,
      cartValue,
    });
  }

  return orders;
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let ordersToScore: UniversalOrderInput[] = [];
    let storeId: string | undefined = undefined;

    if (contentType.includes("text/csv")) {
      const csvText = await req.text();
      ordersToScore = parseCsvToOrders(csvText);
    } else {
      const body = await req.json().catch(() => ({}));
      storeId = body.store_id || body.storeId;

      if (body.csv && typeof body.csv === "string") {
        ordersToScore = parseCsvToOrders(body.csv);
      } else if (Array.isArray(body.orders)) {
        ordersToScore = body.orders.slice(0, 15).map((o: any, idx: number) => ({
          orderId: o.order_id || o.orderId || `bulk_${Date.now()}_${idx + 1}`,
          customerName: o.customer_name || o.customerName || o.name || `Customer ${idx + 1}`,
          phone: String(o.phone || o.mobile || "9876543210"),
          houseFlat: o.house_flat || o.houseFlat || "",
          streetArea: o.street_area || o.streetArea || o.address || "Main Road",
          landmark: o.landmark || "",
          city: o.city || "Bengaluru",
          state: o.state || "Karnataka",
          pincode: String(o.pincode || "560001"),
          paymentMethod: (o.payment_method || o.paymentMethod || "COD").toUpperCase(),
          cartValue: Number(o.cart_value || o.cartValue || o.amount || 1499),
          storeId,
        }));
      }
    }

    if (ordersToScore.length === 0) {
      const errRes = NextResponse.json(
        {
          error: "Bad Request",
          message: "No valid orders found to score. Send CSV text or a JSON payload with up to 15 orders.",
        },
        { status: 400 }
      );
      return applyCors(errRes);
    }

    // Resolve merchant context either via x-api-key header or logged-in dashboard session
    let merchantId: string | undefined;
    let mediumThreshold = 40;
    let customThreshold = 75;
    let upiDiscountAmount = 50;

    const rawApiKey = req.headers.get("x-api-key") || req.headers.get("authorization");
    if (rawApiKey) {
      const auth = await verifyApiKey(rawApiKey);
      if (!auth.valid || !auth.merchant) {
        const errRes = NextResponse.json(
          { error: "Unauthorized", message: auth.error || "Invalid or revoked API Key." },
          { status: 401 }
        );
        return applyCors(errRes);
      }
      merchantId = auth.merchant.merchant_id;
      mediumThreshold = auth.merchant.nudge_threshold;
      customThreshold = auth.merchant.lock_threshold;
      upiDiscountAmount = auth.merchant.upi_discount_amount;
    } else {
      try {
        const supabase = await createServerClient();
        const { data } = await supabase.auth.getUser();
        if (data?.user?.id) {
          merchantId = data.user.id;
        }
      } catch {}
    }

    // Execute Batched Risk Evaluation in a SINGLE structured-JSON Gemini API call
    const batchResult = await evaluateBatchOrders(ordersToScore, {
      merchantId,
      mediumThreshold,
      customThreshold,
      upiDiscountAmount,
    });

    const adminClient = getAdminClient();
    const dbRows: any[] = [];

    // Save scored orders into Supabase & MemoryStore
    for (const evaluated of batchResult.orders) {
      const matchedInput = ordersToScore.find((o) => o.orderId === evaluated.order_id);
      const recordUuid = crypto.randomUUID();
      const actionTaken =
        evaluated.recommendation === "DISABLE_COD"
          ? "LOCK_COD"
          : evaluated.recommendation === "PREPAID_VERIFICATION"
          ? "NUDGE"
          : "ALLOW";
      const addressStr =
        [matchedInput?.houseFlat, matchedInput?.streetArea, matchedInput?.landmark]
          .filter(Boolean)
          .join(", ") || "Unknown";

      dbRows.push({
        id: recordUuid,
        merchant_id: merchantId || null,
        external_order_id: evaluated.order_id,
        source_app: "bulk_csv_scanner",
        customer_name: matchedInput?.customerName || "Customer",
        phone: matchedInput?.phone || "",
        address: addressStr,
        pincode: matchedInput?.pincode || "",
        city: matchedInput?.city || "",
        state: matchedInput?.state || "",
        cart_items: [],
        cart_value: matchedInput?.cartValue || 0,
        initial_payment_method: matchedInput?.paymentMethod || "COD",
        risk_score: evaluated.risk_score,
        risk_level: evaluated.risk_level,
        action_taken: actionTaken,
        scoring_mode: evaluated.scoring_mode,
        ai_reasons: {
          address_quality: evaluated.telemetry.address_quality,
          address_score: evaluated.telemetry.ai_score,
          explanation: evaluated.explanation,
          risk_flags: evaluated.risk_flags,
          rule_reasons: evaluated.telemetry.rule_reasons,
          is_fallback: evaluated.telemetry.is_ai_fallback,
        },
        latency_ms: batchResult.processing_time_ms,
        final_payment_method: matchedInput?.paymentMethod || "COD",
        order_status: evaluated.risk_level === "HIGH" ? "FLAGGED" : "CONFIRMED",
        created_at: evaluated.evaluated_at,
      });

      memoryStore.addOrder({
        id: recordUuid,
        customer_name: matchedInput?.customerName || "Customer",
        phone: matchedInput?.phone || "",
        address: addressStr,
        pincode: matchedInput?.pincode || "",
        city: matchedInput?.city || "",
        state: matchedInput?.state || "",
        cart_items: [],
        cart_value: matchedInput?.cartValue || 0,
        initial_payment_method: matchedInput?.paymentMethod || "COD",
        risk_score: evaluated.risk_score,
        risk_level: evaluated.risk_level,
        ai_reasons: {
          address_quality: evaluated.telemetry.address_quality,
          address_score: evaluated.telemetry.ai_score,
          explanation: evaluated.explanation,
          risk_flags: evaluated.risk_flags,
          rule_reasons: evaluated.telemetry.rule_reasons,
          is_fallback: evaluated.telemetry.is_ai_fallback,
        },
        intervention_triggered: evaluated.intervention_required,
        final_payment_method: (matchedInput?.paymentMethod || "COD") as any,
        order_status: evaluated.risk_level === "HIGH" ? "FLAGGED" : "CONFIRMED",
        created_at: evaluated.evaluated_at,
      });
    }

    if (adminClient && dbRows.length > 0) {
      try {
        const { error } = await adminClient.from("orders").insert(dbRows);
        if (error) console.warn("Supabase bulk-scan insert warning:", error.message);
      } catch (dbErr) {
        console.warn("Supabase bulk-scan insert exception:", dbErr);
      }
    }

    const highRiskCount = batchResult.orders.filter((o) => o.risk_level === "HIGH").length;
    const mediumRiskCount = batchResult.orders.filter((o) => o.risk_level === "MEDIUM").length;
    const lowRiskCount = batchResult.orders.filter((o) => o.risk_level === "LOW").length;

    const responsePayload = {
      total_orders_scanned: batchResult.orders.length,
      processing_time_ms: batchResult.processing_time_ms,
      scoring_mode: batchResult.scoring_mode,
      summary: {
        high_risk_count: highRiskCount,
        medium_risk_count: mediumRiskCount,
        low_risk_count: lowRiskCount,
        estimated_rto_losses_avoided: highRiskCount * 180,
      },
      orders: batchResult.orders.map((o) => {
        const matchedInput = ordersToScore.find((inp) => inp.orderId === o.order_id);
        return {
          order_id: o.order_id,
          customer_name: matchedInput?.customerName || "Customer",
          phone: matchedInput?.phone || "",
          city: matchedInput?.city || "",
          pincode: matchedInput?.pincode || "",
          cart_value: matchedInput?.cartValue || 0,
          payment_method: matchedInput?.paymentMethod || "COD",
          risk_score: o.risk_score,
          risk_level: o.risk_level,
          recommendation: o.recommendation,
          risk_flags: o.risk_flags,
          explanation: o.explanation,
          scoring_mode: o.scoring_mode,
          intervention_required: o.intervention_required,
        };
      }),
    };

    return applyCors(NextResponse.json(responsePayload));
  } catch (err: any) {
    const errorRes = NextResponse.json(
      { error: "Bulk Scan Error", message: err.message },
      { status: 500 }
    );
    return applyCors(errorRes);
  }
}
