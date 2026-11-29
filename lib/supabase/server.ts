import { createServerClient } from "@supabase/ssr";
import { createClient as createLegacyClient, SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { memoryStore } from "./store";
import { CustomerHistory, OrderRecord, Store, WebhookEndpoint, RiskEvent } from "@/types";

/**
 * Standard @supabase/ssr server client for authenticated merchant dashboard requests (enforcing RLS).
 */
export async function createClient() {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Handled in middleware
        }
      },
    },
  });
}

// Legacy server-side singleton client with safe in-memory fallback
let legacySupabaseClient: SupabaseClient | null = null;

export function getSupabaseServer(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !serviceKey || url.includes("your-project-id") || serviceKey.includes("your-service-role")) {
    return null;
  }

  if (!legacySupabaseClient) {
    try {
      legacySupabaseClient = createLegacyClient(url, serviceKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    } catch (e) {
      console.warn("Failed to initialize Supabase server client, using memory store:", e);
      return null;
    }
  }

  return legacySupabaseClient;
}

export async function getCustomerHistoryByPhone(phone: string): Promise<CustomerHistory | null> {
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const client = getSupabaseServer();

  if (client) {
    try {
      const { data, error } = await client
        .from("customer_history")
        .select("*")
        .eq("phone", cleanPhone)
        .maybeSingle();

      if (!error && data) {
        return data as CustomerHistory;
      }
    } catch (err) {
      console.warn("Supabase customer history lookup error, using fallback:", err);
    }
  }

  return memoryStore.getCustomerByPhone(cleanPhone);
}

export async function fetchAllOrders(riskLevel?: string, search?: string, storeId?: string): Promise<OrderRecord[]> {
  const client = getSupabaseServer();

  if (client) {
    try {
      let query = client
        .from("orders")
        .select("*")
        .order("created_at", { ascending: false });

      if (riskLevel && riskLevel !== "ALL") {
        query = query.eq("risk_level", riskLevel);
      }

      if (storeId && storeId !== "ALL") {
        query = query.eq("store_id", storeId);
      }

      const { data, error } = await query;

      if (!error && data && data.length > 0) {
        let results = data as OrderRecord[];
        if (search && search.trim()) {
          const s = search.toLowerCase();
          results = results.filter(
            (o) =>
              o.customer_name?.toLowerCase().includes(s) ||
              o.phone?.includes(s) ||
              o.city?.toLowerCase().includes(s) ||
              o.id?.toLowerCase().includes(s)
          );
        }
        return results;
      }
    } catch (err) {
      console.warn("Supabase fetch orders error, using fallback:", err);
    }
  }

  return memoryStore.getOrders(riskLevel, search, storeId);
}

export async function insertOrder(orderRecord: OrderRecord): Promise<OrderRecord> {
  const client = getSupabaseServer();

  if (client) {
    try {
      const { data, error } = await client.from("orders").insert([orderRecord]).select().single();
      if (!error && data) {
        memoryStore.addOrder(data as OrderRecord);
        return data as OrderRecord;
      }
    } catch (err) {
      console.warn("Supabase insert order error, using fallback:", err);
    }
  }

  return memoryStore.addOrder(orderRecord);
}

export async function getActiveRiskThreshold(): Promise<number> {
  const client = getSupabaseServer();

  if (client) {
    try {
      const { data, error } = await client
        .from("merchant_settings")
        .select("high_risk_threshold")
        .eq("id", "default")
        .maybeSingle();

      if (!error && data && data.high_risk_threshold) {
        return data.high_risk_threshold;
      }
    } catch (err) {
      console.warn("Supabase settings lookup error, using fallback:", err);
    }
  }

  return memoryStore.getHighRiskThreshold();
}

export async function updateActiveRiskThreshold(threshold: number): Promise<number> {
  memoryStore.setHighRiskThreshold(threshold);
  const client = getSupabaseServer();

  if (client) {
    try {
      await client
        .from("merchant_settings")
        .upsert({ id: "default", high_risk_threshold: threshold, updated_at: new Date().toISOString() });
    } catch (err) {
      console.warn("Supabase settings update error, relying on local update:", err);
    }
  }

  return threshold;
}

export async function resetDatabaseDemo(): Promise<{ success: boolean; message: string }> {
  memoryStore.reset();
  const client = getSupabaseServer();

  if (client) {
    try {
      await client.from("orders").delete().neq("id", "00000000-0000-0000-0000-000000000000");
    } catch (err) {
      console.warn("Supabase reset warning:", err);
    }
  }

  return { success: true, message: "Demo data reset successfully to default state" };
}

export async function getAllStores(): Promise<Store[]> {
  const client = getSupabaseServer();
  if (client) {
    try {
      const { data, error } = await client.from("stores").select("*").order("created_at", { ascending: true });
      if (!error && data && data.length > 0) {
        return data as Store[];
      }
    } catch {}
  }
  return memoryStore.getStores();
}

export async function getStore(storeId: string): Promise<Store | null> {
  const client = getSupabaseServer();
  if (client) {
    try {
      const { data, error } = await client.from("stores").select("*").eq("id", storeId).maybeSingle();
      if (!error && data) return data as Store;
    } catch {}
  }
  return memoryStore.getStoreById(storeId);
}

export async function recordLifecycleEvent(eventData: Omit<RiskEvent, "id" | "created_at">): Promise<RiskEvent> {
  const event: RiskEvent = {
    ...eventData,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };

  const client = getSupabaseServer();
  if (client) {
    try {
      await client.from("risk_events").insert([event]);
    } catch {}
  }

  return memoryStore.recordEvent(event);
}

export async function getWebhooks(storeId?: string): Promise<WebhookEndpoint[]> {
  const client = getSupabaseServer();
  if (client) {
    try {
      let q = client.from("webhook_endpoints").select("*");
      if (storeId) q = q.eq("store_id", storeId);
      const { data } = await q;
      if (data && data.length > 0) return data as WebhookEndpoint[];
    } catch {}
  }
  return memoryStore.getWebhooks(storeId);
}

export async function updateOrderOutcome(
  orderId: string,
  updates: {
    final_payment_method?: string;
    order_status?: string;
    lifecycle_status?: string;
    address_confirmed?: boolean;
  }
): Promise<OrderRecord | null> {
  const client = getSupabaseServer();
  if (client) {
    try {
      const dbUpdates: Record<string, any> = {};
      if (updates.final_payment_method) dbUpdates.final_payment_method = updates.final_payment_method;
      if (updates.order_status) dbUpdates.order_status = updates.order_status;
      if (updates.lifecycle_status) dbUpdates.lifecycle_status = updates.lifecycle_status;

      const { data, error } = await client
        .from("orders")
        .update(dbUpdates)
        .eq("id", orderId)
        .select()
        .maybeSingle();

      if (!error && data) {
        memoryStore.updateOrderStatus(orderId, updates);
        return data as OrderRecord;
      }
    } catch (err) {
      console.warn("Supabase updateOrderOutcome error, falling back to memoryStore:", err);
    }
  }

  return memoryStore.updateOrderStatus(orderId, updates);
}
