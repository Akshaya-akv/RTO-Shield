import { NextRequest, NextResponse } from "next/server";
import { validateApiKey, extractApiKeyFromRequest } from "@/lib/auth/keys";
import { memoryStore } from "@/lib/supabase/store";
import { getSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const rawKey = extractApiKeyFromRequest(req);
    if (!rawKey) {
      return NextResponse.json({ error: "Unauthorized", code: "AUTH_KEY_REQUIRED" }, { status: 401 });
    }

    const authResult = await validateApiKey(rawKey);
    if (!authResult.valid) {
      return NextResponse.json({ error: "Forbidden", code: "AUTH_KEY_INVALID" }, { status: 403 });
    }

    const { id } = await params;
    const client = getSupabaseServer();

    let order = null;
    if (client) {
      try {
        const { data } = await client.from("orders").select("*").eq("id", id).maybeSingle();
        if (data) order = data;
      } catch {}
    }

    if (!order) {
      const orders = memoryStore.getOrders();
      order = orders.find((o) => o.id === id);
    }

    if (!order) {
      return NextResponse.json({ error: "Not Found", message: `Order ${id} not found` }, { status: 404 });
    }

    const events = memoryStore.getEvents(id);

    return NextResponse.json({
      order,
      lifecycle_events: events,
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Internal Server Error", message: err.message }, { status: 500 });
  }
}
