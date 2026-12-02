import { servePublicSdkFile } from "@/lib/sdk-files";

export const dynamic = "force-dynamic";

export async function GET() {
  return servePublicSdkFile(
    "rto-shield.js",
    "rto-shield-sdk.js",
    "application/javascript; charset=utf-8"
  );
}
