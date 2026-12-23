import { timingSafeEqual } from "node:crypto";
import { scan } from "../../../lib/scanner/engine";
import {
  adminMissing,
  message,
  requestUser,
  scannerClient,
} from "../../../lib/scanner/server";

export const maxDuration = 300;

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (typeof user !== "string") return user;
  return run(user);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return message("Unauthorized.", 401);
  return run(null);
}

async function run(user: string | null) {
  const db = scannerClient();
  if (!db) return message(adminMissing, 503);
  const start = Date.now();
  let processed = 0;
  do {
    const { data: product, error } = await db.rpc("claim_scan", { p_user: user });
    if (error)
      return message("Check SUPABASE_SECRET_KEY and the Intent Engine migration.", 503);
    if (!product) break;
    let summary;
    let status = 200;
    try {
      summary = await scan(db, product);
    } catch (error) {
      status = 502;
      summary =
        error instanceof Error && error.name === "Error"
          ? error.message
          : "Scan interrupted. Check database access and try again later.";
    }
    const saved = await db
      .from("products")
      .update({ scan_message: summary })
      .eq("user_id", product.user_id)
      .eq("last_scan_at", product.last_scan_at);
    if (saved.error)
      return message("Could not record scan status. Refresh to check your replies.", 503);
    if (user) return message(summary, status);
    processed++;
    // ponytail: process oldest first within one invocation. Use a queue when a daily batch no longer fits.
  } while (Date.now() - start < 160000);
  if (user)
    return message(
      "Save a product with an active platform and wait 10 minutes between scans.",
      429,
    );
  return message(`Products processed: ${processed}.`);
}
