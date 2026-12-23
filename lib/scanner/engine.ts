import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product, Post } from "./index";
import { queries, score, draft, InvalidOutput } from "./ai";
import { exaKey, redditOAuth, searchExa, searchReddit, RateLimit } from "./sources";
import { aiProvider, aiMissing } from "./server";

async function reddit(db: SupabaseClient, query: string) {
  if (!redditOAuth() && exaKey()) return searchReddit(query);
  const slot = (seconds: number, backoff = false) =>
    db.rpc("reddit_slot", { p_seconds: seconds, p_backoff: backoff }).throwOnError();
  const seconds = redditOAuth() ? 2 : 10;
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
  if (platforms.includes("LinkedIn")) searches.push(searchExa("LinkedIn", phrase));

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

  const found = [...posts.values()];
  const report = [`Found ${posts.size} unique posts.`];
  for (const name of platforms) {
    const label =
      exaKey() && (name === "LinkedIn" || !redditOAuth()) ? name + " via Exa" : name;
    report.push(`${label}: ${found.filter((post) => post.platform === name).length}.`);
  }
  type Row = Post & { id: string; intent_score: number | null };
  const opportunities = () =>
    db
      .from("opportunities")
      .select("id,platform,body,source_url,intent_score")
      .eq("user_id", user_id);
  let current: Row[] = [];
  if (posts.size) {
    const rows = found.map((post) => ({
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
    current = (
      await opportunities()
        .in("source_url", [...posts.keys()])
        .throwOnError()
    ).data;
  }

  // Prioritize this scan, then fill the rest of the batch with interrupted work.
  const pending = current.filter((row) => row.intent_score === null);
  const previous = current.length - pending.length;
  if (previous) report.push(`Previously scored: ${previous}.`);
  const ai = aiProvider();
  let scores: number[] = [];
  let drafts = 0;
  if (!ai) notes.add(aiMissing);
  else {
    if (pending.length < 16) {
      const { data: unfinished } = await opportunities()
        .in("platform", platforms)
        .is("intent_score", null)
        .order("created_at")
        .order("id")
        .limit(16)
        .throwOnError();
      const retry = unfinished
        .filter((row) => !posts.has(row.source_url))
        .slice(0, 16 - pending.length);
      if (retry.length) report.push(`Retried from earlier scans: ${retry.length}.`);
      pending.push(...retry);
    }
    try {
      scores = await score(product, pending);
      if (scores.length) report.push(`Scored by ${ai}: ${scores.length}.`);
    } catch (error) {
      notes.add(
        error instanceof Error && error.name === "Error"
          ? error.message
          : "Scoring failed. Retry later.",
      );
    }
    // Bound concurrent model calls and avoid repeatedly hitting an exhausted quota.
    for (let i = 0; i < scores.length; i += 2) {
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
  const all = current
    .flatMap((row) => (row.intent_score === null ? [] : [row.intent_score]))
    .concat(scores);
  const below = all.filter((n) => n < 50).length;
  if (all.length) report.push(`Below 50: ${below}. Qualified: ${all.length - below}.`);
  if (pending.length > scores.length)
    report.push(`Unscored: ${pending.length - scores.length}.`);
  const failed = scores.filter((n) => n >= 50).length - drafts;
  if (failed) report.push(`Drafts awaiting retry: ${failed}.`);
  report.push(`New drafts: ${drafts}.`);
  return [...report, ...notes].join(" ");
}
