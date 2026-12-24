import { scannerClient } from "../../../lib/scanner/server";
import { z } from "zod";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = scannerClient();
  if (!db || !z.string().uuid().safeParse(id).success)
    return new Response(null, { status: 404 });
  const headers = request.headers;
  const preview =
    /bot|crawler|spider|preview|slurp/i.test(headers.get("user-agent") || "") ||
    /prefetch/i.test(
      [headers.get("purpose"), headers.get("sec-purpose")].join(" "),
    );
  const { data, error } = await db.rpc("product_click", {
    p_id: id,
    p_count: request.method === "GET" && !preview,
  });
  const url = typeof data === "string" ? URL.parse(data) : null;
  if (
    error ||
    !url ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.host === new URL(request.url).host
  )
    return new Response("Link unavailable.", { status: 404 });
  return new Response(null, {
    status: 302,
    headers: {
      Location: url.href,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
