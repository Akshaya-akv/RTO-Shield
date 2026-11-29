import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

let fallbackMerchantSettings = {
  store_name: "Apex Electronics Flagship",
  nudge_threshold: 40,
  lock_threshold: 75,
  upi_discount_amount: 50,
};

async function getAuthenticatedMerchantId(): Promise<string> {
  try {
    const supabase = await createServerClient();
    const { data } = await supabase.auth.getUser();
    if (data?.user?.id) {
      return data.user.id;
    }
  } catch {}
  return "00000000-0000-0000-0000-000000000001";
}

export async function GET() {
  const merchantId = await getAuthenticatedMerchantId();
  const adminClient = getAdminClient();

  if (adminClient) {
    try {
      const { data, error } = await adminClient
        .from("merchants")
        .select("store_name, nudge_threshold, lock_threshold, upi_discount_amount")
        .eq("id", merchantId)
        .maybeSingle();

      if (!error && data) {
        return NextResponse.json({ settings: data });
      }
    } catch (err) {
      console.warn("Fetch merchant settings warning:", err);
    }
  }

  return NextResponse.json({ settings: fallbackMerchantSettings });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const merchantId = await getAuthenticatedMerchantId();

    const nudgeThreshold = Number(body.nudge_threshold ?? fallbackMerchantSettings.nudge_threshold);
    const lockThreshold = Number(body.lock_threshold ?? fallbackMerchantSettings.lock_threshold);
    const upiDiscount = Number(body.upi_discount_amount ?? fallbackMerchantSettings.upi_discount_amount);
    const storeName = body.store_name || fallbackMerchantSettings.store_name;

    const adminClient = getAdminClient();
    if (adminClient) {
      try {
        await adminClient.from("merchants").upsert({
          id: merchantId,
          store_name: storeName,
          nudge_threshold: nudgeThreshold,
          lock_threshold: lockThreshold,
          upi_discount_amount: upiDiscount,
        });
      } catch (err) {
        console.warn("Update merchant settings warning:", err);
      }
    }

    fallbackMerchantSettings = {
      store_name: storeName,
      nudge_threshold: nudgeThreshold,
      lock_threshold: lockThreshold,
      upi_discount_amount: upiDiscount,
    };

    return NextResponse.json({
      success: true,
      settings: fallbackMerchantSettings,
      message: "Merchant rules updated successfully.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to update settings", message: err.message }, { status: 500 });
  }
}
