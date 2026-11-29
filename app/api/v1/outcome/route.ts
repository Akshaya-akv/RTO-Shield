import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyApiKey } from "@/lib/api-keys";
import { getAdminClient } from "@/lib/supabase/admin";
import { memoryStore } from "@/lib/supabase/store";

export const dynamic = "force-dynamic";

function applyCors(res: NextResponse): NextResponse {
  res.headers.set("Access-Control-Allow-Origin", "*");
  res.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.headers.set("Access-Control-Allow-Headers", "Content-Type, x-api-key, Idempotency-Key, Authorization");
  return res;
}

export async function OPTIONS() {
  const res = new NextResponse(null, { status: 204 });
  return applyCors(res);
}

const OutcomeRequestSchema = z.object({
  order_record_id: z.string().min(1, "order_record_id is required"),
  final_payment_method: z.enum(["COD", "PREPAID_CONVERTED", "ABANDONED"]).default("PREPAID_CONVERTED"),
  address_confirmed: z.boolean().optional(),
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

    // 2. Validate Request Body
    const rawBody = await req.json().catch(() => ({}));
    const parseResult = OutcomeRequestSchema.safeParse(rawBody);

    if (!parseResult.success) {
      const errRes = NextResponse.json(
        {
          error: "Bad Request",
          message: "Validation failed for outcome reporting.",
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
      return applyCors(errRes);
    }

    const { order_record_id, final_payment_method, address_confirmed } = parseResult.data;

    let orderStatus = "CONFIRMED";
    if (final_payment_method === "ABANDONED") {
      orderStatus = "BLOCKED";
    }

    // 3. Update Order Row scoped to that merchant_id
    const adminClient = getAdminClient();
    let updatedInDb = false;

    if (adminClient) {
      try {
        const { data, error } = await adminClient
          .from("orders")
          .update({
            final_payment_method,
            order_status: orderStatus,
          })
          .eq("id", order_record_id)
          .eq("merchant_id", merchant.merchant_id)
          .select()
          .maybeSingle();

        if (!error && data) {
          updatedInDb = true;
        }
      } catch (dbErr) {
        console.warn("Supabase outcome update error:", dbErr);
      }
    }

    // Update in memory store for local consistency
    memoryStore.updateOrderStatus(order_record_id, {
      final_payment_method,
      order_status: orderStatus,
    });

    const successRes = NextResponse.json({
      success: true,
      order_record_id,
      final_payment_method,
      order_status: orderStatus,
      address_confirmed: Boolean(address_confirmed),
      updated_at: new Date().toISOString(),
    });

    return applyCors(successRes);
  } catch (err: any) {
    console.error("Outcome endpoint error:", err);
    const errRes = NextResponse.json(
      { error: "Internal Server Error", message: err.message },
      { status: 500 }
    );
    return applyCors(errRes);
  }
}
