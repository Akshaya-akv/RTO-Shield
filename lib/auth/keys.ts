import crypto from "crypto";
import { getSupabaseServer } from "@/lib/supabase/server";
import { memoryStore } from "@/lib/supabase/store";
import { ApiKeyRecord, Store } from "@/types";

export function hashApiKey(key: string): string {
  return crypto.createHash("sha256").update(key.trim()).digest("hex");
}

export function generateRawApiKey(environment: "live" | "sandbox" = "live"): string {
  const prefix = environment === "live" ? "rto_live_" : "rto_test_";
  const randomBytes = crypto.randomBytes(18).toString("hex");
  return `${prefix}${randomBytes}`;
}

export async function createApiKey(params: {
  organizationId: string;
  storeId: string;
  name: string;
  environment?: "live" | "sandbox";
}): Promise<{ rawKey: string; keyRecord: ApiKeyRecord }> {
  const env = params.environment || "live";
  const rawKey = generateRawApiKey(env);
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.slice(0, 14);

  const keyRecord: ApiKeyRecord = {
    id: crypto.randomUUID(),
    organization_id: params.organizationId,
    store_id: params.storeId,
    name: params.name,
    key_prefix: keyPrefix,
    key_hash: keyHash,
    environment: env,
    is_active: true,
    created_at: new Date().toISOString(),
  };

  const client = getSupabaseServer();
  if (client) {
    try {
      const { error } = await client.from("api_keys").insert([keyRecord]);
      if (error) {
        console.warn("Supabase API key insert error, falling back to memory store:", error);
        memoryStore.addApiKey(keyRecord);
      }
    } catch (e) {
      console.warn("Supabase insert error:", e);
      memoryStore.addApiKey(keyRecord);
    }
  } else {
    memoryStore.addApiKey(keyRecord);
  }

  return { rawKey, keyRecord };
}

export async function validateApiKey(rawKey: string): Promise<{
  valid: boolean;
  keyRecord?: ApiKeyRecord;
  store?: Store | null;
  error?: string;
}> {
  if (!rawKey || typeof rawKey !== "string") {
    return { valid: false, error: "Missing API key in request" };
  }

  const cleanKey = rawKey.trim();
  if (!cleanKey.startsWith("rto_live_") && !cleanKey.startsWith("rto_test_")) {
    return { valid: false, error: "Invalid API key format. Expected rto_live_... or rto_test_..." };
  }

  const keyHash = hashApiKey(cleanKey);
  const client = getSupabaseServer();

  let keyRecord: ApiKeyRecord | null = null;
  if (client) {
    try {
      const { data, error } = await client
        .from("api_keys")
        .select("*")
        .eq("key_hash", keyHash)
        .eq("is_active", true)
        .maybeSingle();

      if (!error && data) {
        keyRecord = data as ApiKeyRecord;
        // Update last_used_at in background
        client
          .from("api_keys")
          .update({ last_used_at: new Date().toISOString() })
          .eq("id", keyRecord.id)
          .then();
      }
    } catch (e) {
      console.warn("Supabase key lookup error, falling back:", e);
    }
  }

  if (!keyRecord) {
    keyRecord = memoryStore.getApiKeyByHash(keyHash);
  }

  if (!keyRecord || !keyRecord.is_active) {
    return { valid: false, error: "API key is invalid, inactive, or revoked" };
  }

  // Get Store
  let store: Store | null = null;
  if (client) {
    try {
      const { data } = await client.from("stores").select("*").eq("id", keyRecord.store_id).maybeSingle();
      if (data) store = data as Store;
    } catch {}
  }
  if (!store) {
    store = memoryStore.getStoreById(keyRecord.store_id);
  }

  return { valid: true, keyRecord, store };
}

export function extractApiKeyFromRequest(req: Request): string | null {
  // 1. Authorization: Bearer <key>
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
  if (authHeader) {
    const parts = authHeader.split(" ");
    if (parts.length === 2 && (parts[0].toLowerCase() === "bearer" || parts[0].toLowerCase() === "apikey")) {
      return parts[1];
    }
    return authHeader.trim();
  }

  // 2. x-api-key: <key>
  const xApiKey = req.headers.get("x-api-key");
  if (xApiKey) {
    return xApiKey.trim();
  }

  // 3. Query param ?api_key=
  try {
    const url = new URL(req.url);
    const queryKey = url.searchParams.get("api_key") || url.searchParams.get("key");
    if (queryKey) {
      return queryKey.trim();
    }
  } catch {}

  return null;
}
