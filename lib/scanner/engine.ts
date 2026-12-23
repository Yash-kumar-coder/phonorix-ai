import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product, Post } from "./index";
import { queries, score, draft, InvalidOutput } from "./ai";
import { searchLinkedIn, searchReddit, RateLimit } from "./sources";
import { hasAI, aiMissing, redditOAuth } from "./server";

async function reddit(db: SupabaseClient, query: string) {
  const slot = (seconds: number, backoff = false) =>
    db.rpc("reddit_slot", { p_seconds: seconds, p_backoff: backoff }).throwOnError();
  const seconds = redditOAuth ? 2 : 10;
  if (!(await slot(seconds)).data) {
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    if (!(await slot(seconds)).data) throw new Error("Reddit is rate limited. Retry later.");
  }
  try {
    return await searchReddit(query);
  } catch (error) {
    if (error instanceof RateLimit) await slot(error.retrySeconds, true);
    throw error;
  }
}

export async function scan(db: SupabaseClient, product: Product) {
  const { user_id, platforms } = product;
  const [keywords, phrase] = await queries(product);
  const searches = [];
  if (platforms.includes("Reddit")) searches.push(reddit(db, keywords));
  if (platforms.includes("LinkedIn")) searches.push(searchLinkedIn(phrase));

  const notes = new Set<string>();
  const posts = new Map<string, Post>();
  for (const result of await Promise.allSettled(searches)) {
    if (result.status === "rejected") {
      notes.add(
        result.reason instanceof Error && result.reason.name === "Error"
          ? result.reason.message
          : "Search unavailable. Check provider access.",
      );
    } else {
      for (const post of result.value) posts.set(post.source_url, post);
    }
  }

  if (posts.size) {
    const rows = Array.from(posts.values(), (post) => ({
      ...post,
      user_id,
      rule_note:
        post.platform === "Reddit"
          ? "Check the subreddit rules before posting. Disclose any affiliation and avoid promotional links."
          : "LinkedIn is manual. Check the original post and share your reply yourself.",
    }));
    await db
      .from("opportunities")
      .upsert(rows, { onConflict: "user_id,source_url", ignoreDuplicates: true })
      .throwOnError();
  }

  let drafts = 0;
  if (!hasAI) notes.add(aiMissing);
  else {
    // Pick up unfinished work after a missing key, provider outage or interrupted scan.
    const { data: pending } = await db
      .from("opportunities")
      .select("id,platform,body,source_url")
      .eq("user_id", user_id)
      .in("platform", platforms)
      .is("intent_score", null)
      .order("created_at")
      .order("id")
      .limit(16)
      .throwOnError();
    const scores = await score(product, pending);
    // Bound concurrent model calls and avoid repeatedly hitting an exhausted quota.
    for (let i = 0; i < pending.length; i += 2) {
      const results = await Promise.allSettled(
        pending.slice(i, i + 2).map(async (post, j) => {
          const intent = scores[i + j];
          const reply = intent >= 50 ? await draft(product, post) : null;
          await db
            .rpc("score_opportunity", {
              p_user: user_id,
              p_id: post.id,
              p_score: intent,
              p_reply: reply,
            })
            .throwOnError();
          if (reply) drafts++;
        }),
      );
      const failures = results.filter((result) => result.status === "rejected");
      for (const { reason } of failures) {
        notes.add(
          reason instanceof Error && reason.name === "Error"
            ? reason.message
            : "Could not save a result. Retry later.",
        );
      }
      if (failures.some(({ reason }) => !(reason instanceof InvalidOutput))) break;
    }
  }
  return [`Found ${posts.size} unique posts. New drafts: ${drafts}.`, ...notes].join(" ");
}
