import { NextRequest, NextResponse } from "next/server";
import { evaluateBatchOrders, UniversalOrderInput } from "@/lib/risk-engine";
import { insertOrder } from "@/lib/supabase/server";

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

    // Execute Batched Risk Evaluation in a SINGLE structured-JSON Gemini API call
    const batchResult = await evaluateBatchOrders(ordersToScore);

    // Save scored orders asynchronously into Supabase/MemoryStore
    for (const evaluated of batchResult.orders) {
      const matchedInput = ordersToScore.find((o) => o.orderId === evaluated.order_id);
      insertOrder({
        id: evaluated.order_id,
        customer_name: matchedInput?.customerName || "Customer",
        phone: matchedInput?.phone || "",
        address: [matchedInput?.houseFlat, matchedInput?.streetArea, matchedInput?.landmark].filter(Boolean).join(", "),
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
        final_payment_method: matchedInput?.paymentMethod as any,
        order_status: evaluated.risk_level === "HIGH" ? "FLAGGED" : "CONFIRMED",
        created_at: evaluated.evaluated_at,
      }).catch(() => {});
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
      orders: batchResult.orders.map((o) => ({
        order_id: o.order_id,
        risk_score: o.risk_score,
        risk_level: o.risk_level,
        recommendation: o.recommendation,
        risk_flags: o.risk_flags,
        explanation: o.explanation,
        scoring_mode: o.scoring_mode,
        intervention_required: o.intervention_required,
      })),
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
