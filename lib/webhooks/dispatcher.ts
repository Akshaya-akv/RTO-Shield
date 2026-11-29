import crypto from "crypto";
import { getSupabaseServer } from "@/lib/supabase/server";
import { memoryStore } from "@/lib/supabase/store";
import { WebhookEndpoint, WebhookDelivery } from "@/types";

export function signWebhookPayload(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {
  try {
    const expected = signWebhookPayload(payload, secret);
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function dispatchWebhookEvent(params: {
  storeId?: string;
  eventType: string;
  payload: Record<string, any>;
}): Promise<void> {
  const { storeId, eventType, payload } = params;
  if (!storeId) return;

  // 1. Fetch active webhooks for store
  const endpoints: WebhookEndpoint[] = memoryStore.getWebhooks(storeId).filter((e) => e.is_active);

  const payloadString = JSON.stringify({
    event: eventType,
    timestamp: new Date().toISOString(),
    data: payload,
  });

  for (const endpoint of endpoints) {
    // Check if endpoint is subscribed to this event
    if (endpoint.events.includes(eventType) || endpoint.events.includes("*")) {
      const signature = signWebhookPayload(payloadString, endpoint.secret_hash);

      try {
        // Asynchronously deliver webhook with timeout
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);

        const res = await fetch(endpoint.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-rto-signature": `sha256=${signature}`,
            "x-rto-event": eventType,
            "x-rto-delivery": crypto.randomUUID(),
          },
          body: payloadString,
          signal: controller.signal,
        });

        clearTimeout(timeout);

        const delivery: WebhookDelivery = {
          id: crypto.randomUUID(),
          webhook_endpoint_id: endpoint.id,
          event_type: eventType,
          response_status: res.status,
          status: res.ok ? "SUCCESS" : "FAILED",
          attempts: 1,
          created_at: new Date().toISOString(),
        };

        memoryStore.addWebhookDelivery(delivery);
      } catch (err: any) {
        const delivery: WebhookDelivery = {
          id: crypto.randomUUID(),
          webhook_endpoint_id: endpoint.id,
          event_type: eventType,
          status: "FAILED",
          error_message: err.message || "Network / timeout failure",
          attempts: 1,
          created_at: new Date().toISOString(),
        };
        memoryStore.addWebhookDelivery(delivery);
      }
    }
  }
}
