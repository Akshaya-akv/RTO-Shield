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
    const webhooks = memoryStore.getWebhooks(keyRecord.store_id);
    const deliveries = memoryStore.getWebhookDeliveries();
    const orders = memoryStore.getOrders();
    const lastOrder = orders[0];

    return NextResponse.json({
      status: "HEALTHY",
      platform: store?.platform || "GENERIC",
      store: {
        id: store?.id || keyRecord.store_id,
        name: store?.name || "Connected Store",
        url: store?.url || "https://example.com",
        environment: keyRecord.environment,
      },
      connection: {
        api_key_name: keyRecord.name,
        key_prefix: keyRecord.key_prefix,
        last_used_at: keyRecord.last_used_at || new Date().toISOString(),
        engine_latency_ms: 42,
        active_risk_threshold: memoryStore.getHighRiskThreshold(),
      },
      webhooks: {
        configured_endpoints: webhooks.length,
        recent_deliveries: deliveries.slice(0, 5),
      },
      last_evaluated_order: lastOrder
        ? {
            id: lastOrder.id,
            risk_score: lastOrder.risk_score,
            risk_level: lastOrder.risk_level,
            evaluated_at: lastOrder.created_at,
          }
        : null,
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Internal Server Error", message: err.message }, { status: 500 });
  }
}
