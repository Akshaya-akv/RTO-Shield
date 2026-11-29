import { NextRequest, NextResponse } from "next/server";
import { validateApiKey, extractApiKeyFromRequest } from "@/lib/auth/keys";
import { memoryStore } from "@/lib/supabase/store";
import { recordLifecycleEvent } from "@/lib/supabase/server";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const rawKey = extractApiKeyFromRequest(req);
    if (!rawKey) {
      return NextResponse.json({ error: "Unauthorized", code: "AUTH_KEY_REQUIRED" }, { status: 401 });
    }

    const authResult = await validateApiKey(rawKey);
    if (!authResult.valid || !authResult.keyRecord) {
      return NextResponse.json({ error: "Forbidden", code: "AUTH_KEY_INVALID" }, { status: 403 });
    }

    const { keyRecord } = authResult;
    const body = await req.json();

    const orderId = body.order_id || body.orderId || body.id;
    const eventType = body.event_type || body.eventType || body.event;

    if (!orderId || !eventType) {
      return NextResponse.json(
        {
          error: "Bad Request",
          message: "Both 'order_id' and 'event_type' are required.",
          valid_events: [
            "order.created",
            "order.shipped",
            "order.delivered",
            "order.rto",
            "order.cancelled",
            "order.prepaid_converted",
          ],
        },
        { status: 400 }
      );
    }

    // 1. Record event in audit log
    const recordedEvent = await recordLifecycleEvent({
      order_id: orderId,
      store_id: keyRecord.store_id,
      event_type: eventType,
      payload: body.metadata || body,
    });

    // 2. Update order lifecycle status in memory/db
    let lifecycleStatus = "IN_TRANSIT";
    let orderStatus = "CONFIRMED";
    let finalPayment: string | undefined = undefined;

    if (eventType === "order.delivered") {
      lifecycleStatus = "DELIVERED";
    } else if (eventType === "order.rto") {
      lifecycleStatus = "RTO";
      orderStatus = "BLOCKED";
    } else if (eventType === "order.cancelled") {
      lifecycleStatus = "CANCELLED";
      orderStatus = "BLOCKED";
    } else if (eventType === "order.prepaid_converted") {
      finalPayment = "PREPAID_CONVERTED";
    }

    const updated = memoryStore.updateOrderStatus(orderId, {
      lifecycle_status: lifecycleStatus,
      order_status: orderStatus,
      final_payment_method: finalPayment,
    });

    // 3. Feedback loop: update customer fulfillment history
    if (updated && updated.phone) {
      if (eventType === "order.delivered") {
        memoryStore.updateCustomerHistory(updated.phone, "DELIVERED");
      } else if (eventType === "order.rto") {
        memoryStore.updateCustomerHistory(updated.phone, "RTO");
      }
    }

    // 4. Dispatch outbound webhook
    dispatchWebhookEvent({
      storeId: keyRecord.store_id,
      eventType,
      payload: {
        order_id: orderId,
        event_id: recordedEvent.id,
        lifecycle_status: lifecycleStatus,
        timestamp: new Date().toISOString(),
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      event_id: recordedEvent.id,
      order_id: orderId,
      event_type: eventType,
      lifecycle_status: lifecycleStatus,
      timestamp: recordedEvent.created_at,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: "Internal Server Error", message: err.message },
      { status: 500 }
    );
  }
}
