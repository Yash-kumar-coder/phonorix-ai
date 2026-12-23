import type { Post } from "./index";

const limit = 30;
const maxCharacters = 1800;

// PostgreSQL rejects NUL and lone UTF-16 surrogates. Unicode mode preserves intact pairs.
function excerpt(body: string) {
  return body
    .slice(0, maxCharacters)
    .replace(/[\uD800-\uDFFF]/gu, "")
    .replaceAll("\0", "");
}

export class Rejected extends Error {}

class Forbidden extends Rejected {}

export function exaKey() {
  return process.env.EXA_API_KEY?.trim();
}

export function redditOAuth() {
  return !!(process.env.REDDIT_CLIENT_ID?.trim() && process.env.REDDIT_CLIENT_SECRET?.trim());
}

export class RateLimit extends Rejected {
  retrySeconds: number;
  constructor(provider: string, headers: Headers) {
    const retry = headers.get("retry-after") ?? headers.get("x-ratelimit-reset") ?? "";
    const seconds = Number(retry) || (Date.parse(retry) - Date.now()) / 1000;
    const delay = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
    super(`${provider} rate limited. Retry after ${delay} seconds.`);
    this.retrySeconds = delay;
  }
}

async function request(provider: string, url: string, options: RequestInit) {
  const response = await fetch(url, {
    ...options,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  }).catch(() => {
    throw new Error(`${provider} unreachable. Check the connection or try later.`);
  });
  if (response.status === 429) throw new RateLimit(provider, response.headers);
  if (response.status === 403) throw new Forbidden(`${provider} returned 403. Access denied.`);
  if ([400, 401, 404].includes(response.status))
    throw new Rejected(
      `${provider} returned ${response.status}. Check provider access and credentials.`,
    );
  if (!response.ok)
    throw new Error(
      `${provider} returned ${response.status}. Check provider access and credentials.`,
    );
  return response.json().catch(() => {
    throw new Error(`${provider} returned an unreadable response.`);
  });
}

function redditHeaders(authorization?: string) {
  return {
    "User-Agent":
      process.env.REDDIT_USER_AGENT || "web:phonorix-ai:v1.0 (https://phonorix-ai.vercel.app)",
    ...(authorization && { Authorization: authorization }),
  };
}

const redditPost = /^https:\/\/www\.reddit\.com\/(?:r\/\w+\/)?comments\/([a-z0-9]+)\/$/i;

function redditUrl(path: string) {
  const match = path.match(/^\/(?:r\/(\w+)\/)?comments\/([a-z0-9]+)(?:\/|\.|$)/i);
  if (match)
    return `https://www.reddit.com/${match[1] ? "r/" + match[1] + "/" : ""}comments/${match[2]}/`;
}

export async function searchReddit(query: string): Promise<Post[]> {
  if (!redditOAuth() && exaKey()) return searchExa("Reddit", query);
  try {
    return await redditListing(query);
  } catch (error) {
    if (!(error instanceof Forbidden) || !exaKey()) throw error;
    return searchExa("Reddit", query);
  }
}

export async function redditListing(query: string): Promise<Post[]> {
  const id = process.env.REDDIT_CLIENT_ID?.trim();
  const secret = process.env.REDDIT_CLIENT_SECRET?.trim();
  let endpoint = "https://www.reddit.com/search.json";
  let auth;
  if (id && secret) {
    const basic = Buffer.from(`${id}:${secret}`).toString("base64");
    const token = await request("Reddit OAuth", "https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: redditHeaders("Basic " + basic),
      body: new URLSearchParams({ grant_type: "client_credentials" }),
    });
    if (typeof token?.access_token !== "string" || !token.access_token)
      throw new Error("Check REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET.");
    endpoint = "https://oauth.reddit.com/search";
    auth = "Bearer " + token.access_token;
  }
  const params = new URLSearchParams({
    q: query,
    sort: "new",
    t: "month",
    type: "link",
    limit: String(limit),
    raw_json: "1",
  });
  const result = await request(
    auth ? "Reddit" : "Reddit public search",
    endpoint + "?" + params,
    {
      headers: redditHeaders(auth),
    },
  );
  if (!Array.isArray(result?.data?.children))
    throw new Error("Invalid Reddit search response.");
  const posts: Post[] = [];
  for (const row of result.data.children.slice(0, limit)) {
    const p = row?.data;
    if (
      row?.kind !== "t3" ||
      !p ||
      p.locked ||
      p.archived ||
      p.over_18 ||
      p.promoted ||
      p.removed_by_category ||
      p.selftext === "[removed]" ||
      p.author === "[deleted]" ||
      typeof p.title !== "string" ||
      !p.title.trim() ||
      typeof p.permalink !== "string"
    )
      continue;
    const path = redditUrl(p.permalink);
    if (!path) continue;
    const body = [p.title, typeof p.selftext === "string" ? p.selftext : ""].join("\n").trim();
    posts.push({
      platform: "Reddit",
      source_url: path,
      ...(p.created_utc && { published: p.created_utc * 1000 }),
      body: excerpt(body),
    });
  }
  return posts;
}

function exaPostUrl(platform: Post["platform"], raw: string) {
  const url = URL.parse(raw);
  if (!url || url.username || url.password) return;
  if (url.protocol !== "https:" && !(platform === "Reddit" && url.protocol === "http:"))
    return;
  if (platform === "Reddit") {
    if (url.host === "redd.it" && /^\/[a-z0-9]+\/?$/i.test(url.pathname))
      return redditUrl("/comments" + url.pathname);
    if (/^(?:(?:www|old|new|np|m)\.)?reddit\.com$/i.test(url.host))
      return redditUrl(url.pathname);
    return;
  }
  if (!/^(?:[a-z]+\.)?linkedin\.com$/i.test(url.host)) return;
  const match =
    url.pathname.match(/^\/posts\/[^/]*[-_](activity|ugcPost|share)-(\d+)(?:-[\w-]+)?\/?$/) ??
    url.pathname.match(/^\/feed\/update\/urn:li:(activity|ugcPost|share):(\d+)\/?$/);
  if (match) return `https://www.linkedin.com/feed/update/urn:li:${match[1]}:${match[2]}/`;
}

export async function searchExa(
  platform: Post["platform"],
  query: string,
  communities = false,
  recentDays = 0,
  metadataOnly = false,
  onResults?: (count: number) => void,
): Promise<Post[]> {
  const key = exaKey();
  if (!key) throw new Error(`${platform} search requires EXA_API_KEY.`);
  const reddit = platform === "Reddit";
  const result = await request(`${platform} search via Exa`, "https://api.exa.ai/search", {
    method: "POST",
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: metadataOnly ? `Reddit discussion: ${query}` : query,
      ...(recentDays && {
        startPublishedDate: new Date(Date.now() - recentDays * 86400000).toISOString(),
      }),
      includeDomains: metadataOnly
        ? undefined
        : reddit
          ? communities
            ? [
                "reddit.com/r/SaaS/",
                "reddit.com/r/startups/",
                "reddit.com/r/Entrepreneur/",
                "reddit.com/r/indiehackers/",
              ]
            : ["reddit.com", "www.reddit.com", "old.reddit.com", "np.reddit.com", "redd.it"]
          : ["linkedin.com/posts/", "linkedin.com/feed/update/"],
      numResults: limit,
      contents: metadataOnly ? undefined : { text: { maxCharacters } },
    }),
  });
  if (!Array.isArray(result?.results))
    throw new Error(`Invalid Exa response for ${platform}.`);
  const posts: Post[] = [];
  onResults?.(result.results.length);
  const rejected: string[] = [];
  let threads = 0;
  for (const row of result.results.slice(0, limit)) {
    if (typeof row?.url !== "string") continue;
    const source_url = exaPostUrl(platform, row.url);
    if (!source_url) {
      if (reddit && rejected.length < 3) {
        const url = URL.parse(row.url);
        // Never log credentials, search terms, query strings or post text.
        rejected.push(url ? url.hostname + url.pathname.slice(0, 100) : "invalid URL");
      }
      continue;
    }
    if (reddit) threads++;
    const title = typeof row.title === "string" ? row.title.trim() : "";
    const text =
      (typeof row.text === "string" && row.text.trim()) ||
      (Array.isArray(row.highlights)
        ? row.highlights
            .filter((v: unknown) => typeof v === "string")
            .join(" ")
            .trim()
        : "");
    const body = title && !text.startsWith(title) ? (title + "\n" + text).trim() : text;
    if (body && body !== "[removed]" && body !== "[deleted]")
      posts.push({
        platform,
        source_url,
        body: excerpt(body),
        ...(Date.parse(row.publishedDate) && { published: Date.parse(row.publishedDate) }),
      });
  }
  if (reddit && !posts.length && result.results.length)
    console.info("Exa Reddit rejected paths", rejected, "missing content", threads);
  return posts;
}

export async function postReddit(sourceUrl: string, body: string): Promise<string> {
  const id = sourceUrl.match(redditPost)?.[1];
  const { REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USER_TOKEN } = process.env;
  if (!id || !body.trim() || !REDDIT_CLIENT_ID || !REDDIT_CLIENT_SECRET || !REDDIT_USER_TOKEN)
    throw new Error("Reddit posting unavailable. Copy the reply instead.");
  const result = await request("Reddit posting", "https://oauth.reddit.com/api/comment", {
    method: "POST",
    headers: redditHeaders("Bearer " + REDDIT_USER_TOKEN),
    body: new URLSearchParams({ api_type: "json", thing_id: "t3_" + id, text: body }),
  });
  const json = result?.json;
  const name = json?.data?.things?.[0]?.data?.name;
  if (Array.isArray(json?.errors) && json.errors.length)
    throw new Rejected(
      "Reddit did not confirm posting. Check community rules and posting permissions.",
    );
  if (
    !Array.isArray(json?.errors) ||
    typeof name !== "string" ||
    !/^t1_[a-z0-9]+$/i.test(name)
  )
    throw new Error("Reddit did not confirm posting. Check the thread before sharing.");
  return name;
}

export function candidates(posts: Post[], seen = new Set<string>()) {
  const asks = (p: Post) =>
    Number(/\?|looking for|struggling|any recommendations|need help/i.test(p.body));
  const sorted = posts.sort(
    (a, b) => asks(b) - asks(a) || (b.published || 0) - (a.published || 0),
  );
  const unique = new Map<string, Post>();
  for (const post of sorted) {
    if (seen.has(post.source_url)) continue;
    const key = post.source_url.match(redditPost)?.[1]?.toLowerCase() ?? post.source_url;
    if (!unique.has(key)) unique.set(key, post);
  }
  const rows = [...unique.values()];
  // Keep up to ten results from either source when the other dominates recency.
  const reserved = new Set(
    ["Reddit", "LinkedIn"].flatMap((platform) =>
      rows.filter((p) => p.platform === platform).slice(0, 10),
    ),
  );
  let extra = 30 - reserved.size;
  return rows.filter((row) => reserved.has(row) || extra-- > 0);
}
