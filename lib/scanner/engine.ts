import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product, Post } from "./index";
import { clean, queries, score, draft, scoringModels } from "./ai";
import {
  candidates,
  exaKey,
  redditOAuth,
  searchExa,
  searchReddit,
  RateLimit,
} from "./sources";
import { aiProvider, aiMissing } from "./server";

async function reddit(db: SupabaseClient, query: string) {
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
  const phrases = await queries(product);
  const searches = [];
  let redditRaw = 0;
  const countReddit = (n: number) => {
    redditRaw += n;
  };
  const founders = /founder|startup|saas|entrepreneur|indie hacker|first customers/i.test(
    [product.description, product.audience, product.problem, product.keywords].join(" "),
  );
  for (const [i, phrase] of phrases.entries()) {
    if (platforms.includes("Reddit")) {
      if (exaKey() && !redditOAuth())
        searches.push(
          searchExa(
            "Reddit",
            i === 1 ? clean(product.keywords).split(",")[0].trim() || phrase : phrase,
            founders && i === 2,
            false,
            false,
            countReddit,
          ),
        );
      else if (i === 0) searches.push(reddit(db, phrases.map((q) => `(${q})`).join(" OR ")));
    }
    if (platforms.includes("LinkedIn"))
      searches.push(searchExa("LinkedIn", phrase, false, i !== 2));
  }

  const notes = new Set<string>();
  const results: Post[] = [];
  for (const result of await Promise.allSettled(searches)) {
    if (result.status === "rejected") {
      notes.add(
        result.reason instanceof Error && result.reason.name === "Error"
          ? result.reason.message
          : "Search unavailable. Check provider access.",
      );
    } else {
      results.push(...result.value);
    }
  }

  if (
    platforms.includes("Reddit") &&
    exaKey() &&
    !redditOAuth() &&
    !results.some((post) => post.platform === "Reddit") &&
    ![...notes].some((note) => note.includes("Reddit"))
  ) {
    try {
      results.push(
        ...(await searchExa("Reddit", phrases[0], false, false, true, countReddit)),
      );
    } catch {
      notes.add("Reddit metadata search unavailable.");
    }
    if (!results.some((post) => post.platform === "Reddit"))
      notes.add(
        redditRaw
          ? `Exa returned ${redditRaw} raw results for Reddit queries but no usable public threads.`
          : "Exa returned no Reddit results.",
      );
  }
  const found = candidates(results);
  const posts = new Set(found.map((post) => post.source_url));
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
      platform: post.platform,
      source_url: post.source_url,
      body: post.body,
      user_id,
      rule_note:
        post.platform === "Reddit"
          ? "Check the subreddit rules before posting. Disclose any affiliation and avoid promotional links."
          : "LinkedIn is manual. Check the original post and share your reply yourself.",
    }));
    // Split only rejected data batches. Never fan out on auth or network failures.
    async function save(batch: typeof rows): Promise<number> {
      const { error } = await db
        .from("opportunities")
        .upsert(batch, { onConflict: "user_id,source_url", ignoreDuplicates: true });
      if (!error) return 0;
      if (!/^(22|23)/.test(error.code)) throw error;
      if (batch.length === 1) return 1;
      const mid = Math.floor(batch.length / 2);
      return (await save(batch.slice(0, mid))) + (await save(batch.slice(mid)));
    }
    const skipped = await save(rows);
    if (skipped) report.push(`Skipped invalid posts: ${skipped}.`);
    current = (
      await opportunities()
        .in("source_url", [...posts.keys()])
        .throwOnError()
    ).data;
  }

  // Reserve two batches for interrupted work even when this scan fills all 30 slots.
  const byUrl = new Map(current.map((row) => [row.source_url, row]));
  const pending = found
    .map((post) => byUrl.get(post.source_url))
    .filter((row): row is Row => row?.intent_score === null);
  const previous = current.length - pending.length;
  if (previous) report.push(`Previously scored: ${previous}.`);
  const ai = aiProvider();
  const scores: number[] = [];
  let drafts = 0;
  if (!ai) notes.add(aiMissing);
  else {
    {
      const { data: unfinished } = await opportunities()
        .in("platform", platforms)
        .is("intent_score", null)
        .order("created_at")
        .order("id")
        .limit(30)
        .throwOnError();
      const retry = unfinished
        .filter((row) => !posts.has(row.source_url))
        .slice(0, Math.max(12, 30 - pending.length));
      if (retry.length) report.push(`Retried from earlier scans: ${retry.length}.`);
      const deferred = Math.max(0, pending.length + retry.length - 30);
      if (deferred) report.push(`Queued for later: ${deferred}.`);
      pending.splice(30 - retry.length);
      pending.unshift(...retry);
    }
    const models = pending.length ? await scoringModels() : [];
    const used = new Set<string>();
    const draftedWith = new Set<string>();
    const deadline = Date.now() + 120000;
    for (let start = 0; start < pending.length && Date.now() < deadline; start += 6) {
      const batch = pending.slice(start, start + 6);
      let values: number[];
      try {
        values = await score(product, batch, models, used);
        scores.push(...values);
      } catch (error) {
        notes.add(
          error instanceof Error && error.name === "Error"
            ? error.message
            : "Scoring failed. Retry later.",
        );
        if (!models.length) break;
        continue;
      }
      // Bound concurrent model calls and avoid repeatedly hitting an exhausted quota.
      for (let i = 0; i < values.length && Date.now() < deadline; i += 2) {
        const results = await Promise.allSettled(
          batch.slice(i, i + 2).map(async (post, j) => {
            const intent = values[i + j];
            const reply =
              intent >= 50 ? await draft(product, post, models, draftedWith) : null;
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
      }
    }
    if (scores.length)
      report.push(`Scored by ${ai}: ${scores.length}. Models: ${[...used].join(", ")}.`);
    if (draftedWith.size) report.push(`Drafted with ${[...draftedWith].join(", ")}.`);
    if (Date.now() >= deadline)
      notes.add("Time limit reached. Unfinished posts remain queued.");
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
