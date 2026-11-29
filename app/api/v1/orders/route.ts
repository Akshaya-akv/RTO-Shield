import { NextRequest, NextResponse } from "next/server";
import { validateApiKey, extractApiKeyFromRequest } from "@/lib/auth/keys";
import { fetchAllOrders } from "@/lib/supabase/server";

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
    const url = new URL(req.url);
    const riskLevel = url.searchParams.get("risk_level") || "ALL";
    const search = url.searchParams.get("search") || undefined;
    const limit = parseInt(url.searchParams.get("limit") || "50", 10);

    const orders = await fetchAllOrders(riskLevel, search);
    const paginated = orders.slice(0, Math.min(limit, 100));

    return NextResponse.json({
      store: {
        id: store?.id || keyRecord.store_id,
        name: store?.name || "Connected Store",
        environment: keyRecord.environment,
      },
      total_count: orders.length,
      returned_count: paginated.length,
      orders: paginated.map((o) => ({
        id: o.id,
        customer_name: o.customer_name,
        phone: o.phone,
        address: o.address,
        city: o.city,
        state: o.state,
        pincode: o.pincode,
        cart_value: o.cart_value,
        initial_payment_method: o.initial_payment_method,
        final_payment_method: o.final_payment_method,
        risk_score: o.risk_score,
        risk_level: o.risk_level,
        order_status: o.order_status,
        created_at: o.created_at,
        flags: o.ai_reasons?.risk_flags || [],
      })),
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Internal Server Error", message: err.message }, { status: 500 });
  }
}
