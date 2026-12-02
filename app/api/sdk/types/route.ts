import { servePublicSdkFile } from "@/lib/sdk-files";

export const dynamic = "force-dynamic";

export async function GET() {
  return servePublicSdkFile(
    "rto-shield.d.ts",
    "rto-shield.d.ts",
    "application/typescript; charset=utf-8"
  );
}
