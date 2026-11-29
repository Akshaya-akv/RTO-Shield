import crypto from "crypto";
import { getAdminClient } from "./supabase/admin";

export interface VerifiedMerchantConfig {
  merchant_id: string;
  store_name: string;
  nudge_threshold: number;
  lock_threshold: number;
  upi_discount_amount: number;
  key_id: string;
}

/**
 * Deterministic SHA-256 hex helper for API keys and normalized 10-digit customer phone numbers.
 */
export function hashValue(input: string): string {
  return crypto.createHash("sha256").update(input.trim()).digest("hex");
}

/**
 * Generates a production API key.
 * Format: rtos_live_<48-hex-chars>
 * Never stored raw in the database.
 */
export function generateApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const randomBytes = crypto.randomBytes(24).toString("hex"); // 48 hex chars
  const rawKey = `rtos_live_${randomBytes}`;
  const keyPrefix = rawKey.slice(0, 14); // e.g. 'rtos_live_9a4f'
  const keyHash = hashValue(rawKey);

  return { rawKey, keyPrefix, keyHash };
}

// Fallback in-memory map for demo keys during testing or when Supabase keys are not set
const localKeyCache = new Map<string, VerifiedMerchantConfig>([
  [
    hashValue("rtos_live_demo_key_8888"),
    {
      merchant_id: "00000000-0000-0000-0000-000000000001",
      store_name: "Apex Electronics Flagship",
      nudge_threshold: 40,
      lock_threshold: 75,
      upi_discount_amount: 50,
      key_id: "00000000-0000-0000-0000-000000000099",
    },
  ],
  [
    hashValue("rto_live_demo_key_8888"),
    {
      merchant_id: "00000000-0000-0000-0000-000000000001",
      store_name: "Apex Electronics Flagship",
      nudge_threshold: 40,
      lock_threshold: 75,
      upi_discount_amount: 50,
      key_id: "00000000-0000-0000-0000-000000000099",
    },
  ],
]);

/**
 * Hashes incoming x-api-key, queries api_keys joined with merchants where is_active = true,
 * updates last_used_at asynchronously, and returns merchant config.
 */
export async function verifyApiKey(rawKey: string): Promise<{
  valid: boolean;
  merchant?: VerifiedMerchantConfig;
  error?: string;
}> {
  if (!rawKey || typeof rawKey !== "string") {
    return { valid: false, error: "Missing API Key. Pass 'x-api-key' or 'Authorization: Bearer <KEY>'." };
  }

  const cleanKey = rawKey.trim().replace(/^Bearer\s+/i, "");
  const keyHash = hashValue(cleanKey);

  const adminClient = getAdminClient();
  if (adminClient) {
    try {
      const { data, error } = await adminClient
        .from("api_keys")
        .select(`
          id,
          key_prefix,
          is_active,
          merchant_id,
          merchants (
            id,
            store_name,
            nudge_threshold,
            lock_threshold,
            upi_discount_amount
          )
        `)
        .eq("key_hash", keyHash)
        .eq("is_active", true)
        .maybeSingle();

      if (!error && data && data.merchants) {
        // Update last_used_at asynchronously
        adminClient
          .from("api_keys")
          .update({ last_used_at: new Date().toISOString() })
          .eq("id", data.id)
          .then();

        const merchantData = Array.isArray(data.merchants) ? data.merchants[0] : data.merchants;
        return {
          valid: true,
          merchant: {
            merchant_id: data.merchant_id,
            store_name: merchantData.store_name || "Merchant Store",
            nudge_threshold: merchantData.nudge_threshold ?? 40,
            lock_threshold: merchantData.lock_threshold ?? 75,
            upi_discount_amount: merchantData.upi_discount_amount ?? 50,
            key_id: data.id,
          },
        };
      }
    } catch (err) {
      console.warn("Supabase API key verification query failed, checking local cache:", err);
    }
  }

  // Fallback to local key cache for demo/testing
  const cached = localKeyCache.get(keyHash);
  if (cached) {
    return { valid: true, merchant: cached };
  }

  return { valid: false, error: "Invalid, revoked, or non-existent API Key." };
}

/**
 * Register an active API key in memory or Supabase.
 */
export function registerLocalKey(keyHash: string, config: VerifiedMerchantConfig) {
  localKeyCache.set(keyHash, config);
}
