import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const zipPath = path.join(process.cwd(), "public", "downloads", "rto-shield-woocommerce.zip");
    if (!fs.existsSync(zipPath)) {
      return NextResponse.json({ error: "Plugin ZIP package not found" }, { status: 404 });
    }

    const fileBuffer = fs.readFileSync(zipPath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="rto-shield-woocommerce.zip"',
        "Content-Length": String(fileBuffer.length),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: "Failed to download plugin", message: err.message }, { status: 500 });
  }
}
