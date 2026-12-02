import { NextRequest, NextResponse } from "next/server";
import { buildExternalDemoHtml } from "@/lib/external-demo-template";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const requestedOrigin = searchParams.get("origin");

  let safeOrigin = req.nextUrl.origin;
  if (requestedOrigin && /^https?:\/\/[^/\s]+$/i.test(requestedOrigin)) {
    safeOrigin = requestedOrigin;
  }

  const html = buildExternalDemoHtml(safeOrigin);

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": 'attachment; filename="rto-shield-external-demo.html"',
      "Cache-Control": "no-store, must-revalidate",
    },
  });
}
