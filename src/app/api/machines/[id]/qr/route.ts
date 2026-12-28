import QRCode from "qrcode";
import { requireOffice } from "@/lib/auth-guard";
import { getMachine } from "@/lib/db";
import { jsonError, publicCheckUrl, requestOrigin } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machineId = decodeURIComponent(id);
  const machine = getMachine(machineId);
  if (!machine) return jsonError("Machine not found", 404);
  const url = publicCheckUrl(requestOrigin(request), machine.id);
  const png = await QRCode.toBuffer(url, {
    type: "png",
    width: 512,
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#12202b", light: "#ffffff" },
  });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      "X-YardCheck-Url": url,
    },
  });
}
