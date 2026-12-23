import { z } from "zod";
import { canPost, message, requestUser, scannerClient } from "../../../lib/scanner/server";
import { postReddit, Rejected, RateLimit } from "../../../lib/scanner/sources";

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (typeof user !== "string") return user;
  const db = scannerClient();
  if (!db || !canPost(user))
    return message("Reddit posting is unavailable. Copy your approved reply instead.", 403);

  const parsed = z
    .object({ id: z.uuid(), body: z.string().min(1).max(1500) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return message("Invalid draft.", 400);
  const { id, body } = parsed.data;
  const slot = await db.rpc("reddit_slot", { p_seconds: 2, p_backoff: false });
  if (!slot.data) return message("Reddit is busy. Wait before trying again.", 429);
  const delivery = (comment: string | null) =>
    db.rpc("reddit_delivery", {
      p_user: user,
      p_id: id,
      p_expected: body,
      p_comment: comment,
    });
  const { data: url, error } = await delivery(null);
  if (error || !url)
    return message("Unavailable or already submitted. Refresh your replies.", 409);
  try {
    const comment = await postReddit(url, body);
    const saved = await delivery(comment);
    if (saved.error || !saved.data)
      return message(
        "Reddit accepted the reply but its status could not be saved. Check the thread.",
        502,
      );
    return message("Reply posted to Reddit.");
  } catch (error) {
    // Only unlock a retry when we know the API refused the request.
    if (error instanceof Rejected) {
      if (error instanceof RateLimit)
        await db.rpc("reddit_slot", { p_seconds: error.retrySeconds, p_backoff: true });
      await db
        .from("drafts")
        .update({ post_started_at: null })
        .eq("user_id", user)
        .eq("id", id)
        .is("reddit_comment", null);
      return message(error.message, error instanceof RateLimit ? 429 : 422);
    }
    return message(
      "No confirmation from Reddit. Check the thread before sharing. Automatic retries are disabled.",
      502,
    );
  }
}
