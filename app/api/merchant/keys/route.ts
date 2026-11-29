import { NextRequest, NextResponse } from "next/server";
import { generateApiKey, registerLocalKey } from "@/lib/api-keys";
import { getAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// In-memory demo keys for fallback
let fallbackKeys: Array<{
  id: string;
  merchant_id: string;
  label: string;
  key_prefix: string;
  key_hash: string;
  is_active: boolean;
  last_used_at: string | null;
  created_at: string;
}> = [
  {
    id: "demo-key-1",
    merchant_id: "00000000-0000-0000-0000-000000000001",
    label: "Production Shopify Key",
    key_prefix: "rtos_live_demo",
    key_hash: "hash_demo_1",
    is_active: true,
    last_used_at: new Date().toISOString(),
    created_at: new Date(Date.now() - 30 * 86400000).toISOString(),
  },
  {
    id: "demo-key-2",
    merchant_id: "00000000-0000-0000-0000-000000000001",
    label: "WooCommerce Production Key",
    key_prefix: "rtos_live_woo7",
    key_hash: "hash_demo_2",
    is_active: true,
    last_used_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    created_at: new Date(Date.now() - 14 * 86400000).toISOString(),
  },
];

async function getAuthenticatedMerchantId(): Promise<string> {
  try {
    const supabase = await createServerClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user?.id) {
      return data.user.id;
    }
  } catch {}
  return "00000000-0000-0000-0000-000000000001"; // Fallback demo merchant
}

export async function GET() {
  const merchantId = await getAuthenticatedMerchantId();
  const adminClient = getAdminClient();

  if (adminClient) {
    try {
      const { data, error } = await adminClient
        .from("api_keys")
        .select("id, label, key_prefix, is_active, last_used_at, created_at")
        .eq("merchant_id", merchantId)
        .order("created_at", { ascending: false });

      if (!error && data) {
        return NextResponse.json({ keys: data });
      }
    } catch (err) {
      console.warn("Fetch API keys database warning:", err);
    }
  }

  return NextResponse.json({
    keys: fallbackKeys.filter((k) => k.merchant_id === merchantId),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const label = body.label || "Production API Key";
    const merchantId = await getAuthenticatedMerchantId();

    const { rawKey, keyPrefix, keyHash } = generateApiKey();
    const keyId = crypto.randomUUID();

    const adminClient = getAdminClient();
    if (adminClient) {
      try {
        await adminClient.from("api_keys").insert([
          {
            id: keyId,
            merchant_id: merchantId,
            label,
            key_prefix: keyPrefix,
            key_hash: keyHash,
            is_active: true,
            created_at: new Date().toISOString(),
          },
        ]);
      } catch (err) {
        console.warn("Insert API key database warning:", err);
      }
    }

    // Register in local key cache so verifyApiKey can authenticate it immediately
    registerLocalKey(keyHash, {
      merchant_id: merchantId,
      store_name: "Connected Store",
      nudge_threshold: 40,
      lock_threshold: 75,
      upi_discount_amount: 50,
      key_id: keyId,
    });

    fallbackKeys.unshift({
      id: keyId,
      merchant_id: merchantId,
      label,
      key_prefix: keyPrefix,
      key_hash: keyHash,
      is_active: true,
      last_used_at: null,
      created_at: new Date().toISOString(),
    });

    // Return the raw key ONCE to the merchant UI
    return NextResponse.json({
      success: true,
      rawKey,
      keyPrefix,
      label,
      id: keyId,
      message: "API key generated successfully. Save this secret key now; it cannot be viewed again.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to create API key", message: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const keyId = searchParams.get("id");

    if (!keyId) {
      return NextResponse.json({ error: "API Key ID is required" }, { status: 400 });
    }

    const merchantId = await getAuthenticatedMerchantId();
    const adminClient = getAdminClient();

    if (adminClient) {
      try {
        await adminClient
          .from("api_keys")
          .update({ is_active: false })
          .eq("id", keyId)
          .eq("merchant_id", merchantId);
      } catch (err) {
        console.warn("Revoke API key database warning:", err);
      }
    }

    // Update in fallback cache
    fallbackKeys = fallbackKeys.map((k) =>
      k.id === keyId ? { ...k, is_active: false } : k
    );

    return NextResponse.json({ success: true, message: "API key revoked successfully." });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to revoke API key", message: err.message }, { status: 500 });
  }
}
