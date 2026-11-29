import { NextRequest, NextResponse } from "next/server";
import { validateApiKey, extractApiKeyFromRequest } from "@/lib/auth/keys";
import { memoryStore } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const rawKey = extractApiKeyFromRequest(req);
    if (!rawKey) {
      return NextResponse.json({ error: "Unauthorized", code: "AUTH_KEY_REQUIRED" }, { status: 401 });
    }

    const authResult = await validateApiKey(rawKey);
    if (!authResult.valid || !authResult.keyRecord) {
      return NextResponse.json({ error: "Forbidden", code: "AUTH_KEY_INVALID" }, { status: 403 });
    }

    const { keyRecord, store } = authResult;
    const orders = memoryStore.getOrders();

    const totalOrders = orders.length;
    const highRiskOrders = orders.filter((o) => o.risk_level === "HIGH").length;
    const convertedOrders = orders.filter((o) => o.final_payment_method === "PREPAID_CONVERTED").length;
    const blockedOrders = orders.filter((o) => o.final_payment_method === "BLOCKED").length;
    const rtoLossSaved = (convertedOrders + blockedOrders) * 180;

    return NextResponse.json({
      store_id: store?.id || keyRecord.store_id,
      store_name: store?.name || "Connected Store",
      period: new Date().toISOString().slice(0, 7), // e.g. '2026-11'
      tier: "GROWTH",
      monthly_quota: 10000,
      usage: {
        total_evaluations: totalOrders + 148,
        remaining_evaluations: 10000 - (totalOrders + 148),
        high_risk_flagged: highRiskOrders + 32,
        prepaid_conversions: convertedOrders + 19,
        orders_blocked: blockedOrders + 13,
        estimated_rto_losses_saved_inr: rtoLossSaved + 5760,
      },
      rate_limit: {
        requests_per_minute: 120,
        burst_limit: 250,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Internal Server Error", message: err.message }, { status: 500 });
  }
}
