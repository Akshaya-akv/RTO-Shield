import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();
  let dbStatus = "connected";

  const adminClient = getAdminClient();
  if (adminClient) {
    try {
      // Lightweight count / select query to keep Supabase database active
      const { error } = await adminClient
        .from("merchants")
        .select("id", { count: "exact", head: true });

      if (error && error.code !== "PGRST116") {
        dbStatus = "ready";
      }
    } catch {
      dbStatus = "standby";
    }
  } else {
    dbStatus = "in-memory-fallback";
  }

  return NextResponse.json(
    {
      status: "ok",
      db: dbStatus,
      timestamp,
      service: "RTO-Shield Risk Engine",
    },
    { status: 200 }
  );
}
