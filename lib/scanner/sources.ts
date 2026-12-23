import type { Post } from "./index";

const limit = 8;
const maxCharacters = 1800;

export class Rejected extends Error {}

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
  if ([400, 401, 403, 404].includes(response.status))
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

const redditPost = /^https:\/\/www\.reddit\.com\/r\/\w+\/comments\/([a-z0-9]+)\/$/i;

export async function searchReddit(query: string): Promise<Post[]> {
  const { REDDIT_CLIENT_ID: id, REDDIT_CLIENT_SECRET: secret } = process.env;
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
    const path = p.permalink.match(/^\/r\/\w+\/comments\/[a-z0-9]+\//i)?.[0];
    if (!path) continue;
    const body = [p.title, typeof p.selftext === "string" ? p.selftext : ""].join("\n").trim();
    posts.push({
      platform: "Reddit",
      source_url: "https://www.reddit.com" + path,
      body: body.slice(0, maxCharacters),
    });
  }
  return posts;
}

export async function searchLinkedIn(query: string): Promise<Post[]> {
  const key = process.env.EXA_API_KEY;
  if (!key) throw new Error("LinkedIn search requires EXA_API_KEY.");
  const result = await request("Exa", "https://api.exa.ai/search", {
    method: "POST",
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      includeDomains: ["linkedin.com/posts/", "linkedin.com/feed/update/"],
      numResults: limit,
      contents: { text: { maxCharacters } },
    }),
  });
  if (!Array.isArray(result?.results)) throw new Error("Invalid Exa search response.");
  const posts: Post[] = [];
  for (const row of result.results.slice(0, limit)) {
    if (typeof row?.url !== "string" || typeof row.text !== "string" || !row.text.trim())
      continue;
    const url = URL.parse(row.url);
    if (!url || url.protocol !== "https:" || !/^(?:[a-z]+\.)?linkedin\.com$/i.test(url.host))
      continue;
    const match =
      url.pathname.match(
        /^\/posts\/[^/]*[-_](activity|ugcPost|share)-(\d+)(?:-[\w-]+)?\/?$/,
      ) ?? url.pathname.match(/^\/feed\/update\/urn:li:(activity|ugcPost|share):(\d+)\/?$/);
    if (!match) continue;
    const urn = match[1] + ":" + match[2];
    posts.push({
      platform: "LinkedIn",
      source_url: "https://www.linkedin.com/feed/update/urn:li:" + urn + "/",
      body: row.text.trim().slice(0, maxCharacters),
    });
  }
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
