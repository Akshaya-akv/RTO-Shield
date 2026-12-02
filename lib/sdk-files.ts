import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";

/**
 * Serves a file from /public as a clean, non-cached downloadable attachment.
 */
export async function servePublicSdkFile(
  publicFileName: string,
  downloadFileName: string,
  contentType: string
): Promise<NextResponse> {
  try {
    const filePath = path.join(process.cwd(), "public", publicFileName);
    const contents = await fs.readFile(filePath, "utf-8");

    return new NextResponse(contents, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${downloadFileName}"`,
        "Cache-Control": "no-store, must-revalidate",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: "File Not Found", message: `Unable to read ${publicFileName}: ${err?.message || "unknown error"}` },
      { status: 404 }
    );
  }
}
