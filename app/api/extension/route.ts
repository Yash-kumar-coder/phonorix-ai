import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  message,
  requestUser,
  scannerClient,
} from "../../../lib/scanner/server";

const secret = () => randomBytes(32).toString("hex");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const key = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().uuid();
const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable();
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generate"), replace: z.boolean().optional() }),
  z.object({
    action: z.enum(["revoke", "status", "advance", "pause", "resume"]),
  }),
  z.object({
    action: z.literal("target"),
    unit: z.enum(["days", "comments"]),
    target: z.number().int().min(1).max(365),
  }),
  z.object({ action: z.literal("metrics-next") }),
  z.object({
    action: z.literal("metrics-report"),
    ticket: id,
    report: z
      .object({
        likes: count,
        comments: count,
        replyLikes: count,
        replyComments: count,
        own: z.boolean(),
        views: count,
      })
      .refine((row) => row.own || row.views === null),
  }),
  z.object({ action: z.literal("connect"), code: key }),
  z.object({
    action: z.literal("claim"),
    id,
    text: z.string().min(1).max(1500),
  }),
  z.object({
    action: z.literal("posted"),
    id,
    url: z
      .string()
      .max(2048)
      .regex(/^https:\/\/www\.linkedin\.com\/feed\/update\/[^\s]+$/)
      .optional(),
  }),
  z.object({
    action: z.enum(["failed", "restricted"]),
    id,
    reason: z
      .enum([
        "Account mismatch",
        "Identity unverified",
        "Check LinkedIn",
        "Editor unavailable",
        "Delivery unconfirmed",
        "Paused",
        "LinkedIn warning",
      ])
      .or(
        z
          .string()
          .regex(
            /^Account mismatch\. Expected @[\p{L}\p{N}_.-]{1,100}, detected @[\p{L}\p{N}_.-]{1,100}$/u,
          ),
      ),
  }),
]);

async function handle(request: Request) {
  const db = scannerClient();
  if (!db) return message("Extension service unavailable.", 503);
  const parsed =
    request.method === "GET"
      ? null
      : input.safeParse(await request.json().catch(() => null));
  if (parsed && !parsed.success) return message("Invalid request.", 400);
  const body = parsed?.data;
  const action = body?.action ?? "poll";
  const args: Record<string, string> = { p_action: action };
  const output: Record<string, string> = {};
  if (["generate", "revoke", "status", "target", "advance"].includes(action)) {
    const user = await requestUser(request);
    if (typeof user !== "string") return user;
    args.p_user = user;
    if (body?.action === "target") args.p_value = JSON.stringify(body);
    if (body?.action === "generate") {
      const code = secret();
      const { data: expiresAt, error } = await db.rpc("issue_extension_code", {
        p_user: user,
        p_hash: hash(code),
        p_replace: body.replace === true,
      });
      if (error) {
        console.error("Extension pairing failed", error.code);
        return message(
          "Could not save a connect code. Try again or contact support.",
          503,
        );
      }
      if (!expiresAt)
        return message(
          "An extension is already connected. Refresh status before replacing it.",
          409,
        );
      return Response.json(
        { code, expiresAt },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    args.p_hash = hash("");
  } else if (body?.action === "connect") {
    args.p_hash = hash(body.code);
    output.token = secret();
    args.p_value = hash(output.token);
  } else {
    const token = request.headers
      .get("authorization")
      ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!token) return message("Connect the extension.", 401);
    args.p_hash = hash(token);
    if (body?.action === "metrics-next" || body?.action === "metrics-report") {
      const { data, error } = await db.rpc("extension_metrics", {
        p_hash: args.p_hash,
        ...(body.action === "metrics-report" && {
          p_ticket: body.ticket,
          p_report: body.report,
        }),
      });
      if (error) return message("Metrics unavailable.", 503);
      if (!data) return message("Connect the extension.", 401);
      return Response.json(data, {
        status: data.saved === false ? 409 : 200,
        headers: { "Cache-Control": "no-store" },
      });
    }
    if (body && "id" in body) args.p_id = body.id;
    if (body?.action === "claim") args.p_value = body.text;
    if (body && "reason" in body) args.p_value = body.reason;
    if (body?.action === "posted" && body.url) args.p_url = body.url;
  }
  const { data, error } = await db.rpc("extension_action", args);
  if (error) return message("Extension service unavailable.", 503);
  if (!data)
    return message(
      "Expired code, revoked connection or unavailable job.",
      action === "claim" ? 409 : 401,
    );
  return Response.json(
    { ...data, ...output },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export { handle as GET, handle as POST };
