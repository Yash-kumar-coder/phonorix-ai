import test from "node:test";
import assert from "node:assert/strict";
import {
  candidates,
  postReddit,
  RateLimit,
  searchExa,
  searchReddit,
} from "../lib/scanner/sources.ts";

test("Reddit public and OAuth search, provider throttling and explicit posting", async (t) => {
  delete process.env.EXA_API_KEY;
  delete process.env.REDDIT_CLIENT_ID;
  delete process.env.REDDIT_CLIENT_SECRET;
  delete process.env.REDDIT_USER_TOKEN;
  const post = { title: "Best tool?", permalink: "/r/tools/comments/ab12/tools/" };
  const listing = Response.json({
    data: {
      children: [
        post,
        { ...post, locked: true },
        { ...post, permalink: "//evil.example" },
      ].map((data) => ({ kind: "t3", data })),
    },
  });
  const requests = t.mock.method(globalThis, "fetch", async () => listing.clone());
  const source_url = "https://www.reddit.com/r/tools/comments/ab12/";
  const [result, ...extra] = await searchReddit("test & query");
  assert.deepEqual(result, { platform: "Reddit", source_url, body: post.title });
  assert.equal(extra.length, 0);
  const [url, init] = requests.mock.calls[0].arguments;
  assert.equal(new URL(url).hostname, "www.reddit.com");
  assert.equal(new URL(url).searchParams.get("q"), "test & query");
  assert(!init.headers.Authorization);
  await assert.rejects(postReddit(source_url, "Reply"), /unavailable/);
  requests.mock.mockImplementationOnce(
    async () => new Response("", { status: 429, headers: { "Retry-After": "75" } }),
  );
  await assert.rejects(
    searchReddit("test"),
    (error) => error instanceof RateLimit && error.retrySeconds === 75,
  );

  process.env.REDDIT_CLIENT_ID = "test-id";
  process.env.REDDIT_CLIENT_SECRET = "test-secret";
  requests.mock.mockImplementationOnce(async () =>
    Response.json({ access_token: "app-only" }),
  );
  assert.deepEqual(await searchReddit("test"), [result]);
  const [endpoint, search] = requests.mock.calls.at(-1).arguments;
  assert.equal(new URL(endpoint).hostname, "oauth.reddit.com");
  assert.equal(search.headers.Authorization, "Bearer app-only");
  await assert.rejects(postReddit(source_url, "Reply"), /unavailable/);

  process.env.REDDIT_USER_TOKEN = "test-user";
  await assert.rejects(postReddit("https://evil.example", "Reply"), /unavailable/);
  requests.mock.mockImplementationOnce(async () =>
    Response.json({ json: { errors: [], data: { things: [{ data: { name: "t1_ok" } }] } } }),
  );
  assert.equal(await postReddit(source_url, "Reply"), "t1_ok");
  const [comment, reply] = requests.mock.calls.at(-1).arguments;
  assert.equal(comment, "https://oauth.reddit.com/api/comment");
  assert.equal(reply.headers.Authorization, "Bearer test-user");
  assert.equal(reply.body.get("thing_id"), "t3_ab12");
  assert.equal(reply.body.get("text"), "Reply");
  requests.mock.mockImplementationOnce(async () =>
    Response.json({ json: { errors: [["RATELIMIT"]] } }),
  );
  await assert.rejects(postReddit(source_url, "Reply"), /did not confirm/);
});

test("Exa only returns public LinkedIn post URLs without tracking", async (t) => {
  process.env.EXA_API_KEY = " test-key ";
  const call = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [
        "https://www.linkedin.com/posts/name_tools-activity-123-abCD?utm_source=test",
        "https://linkedin.com.evil/posts/name-activity-123",
        "https://linkedin.com/in/person",
      ].map((url) => ({ url, text: "Any tools?" })),
    }),
  );
  assert.deepEqual(await searchExa("LinkedIn", "tools"), [
    {
      platform: "LinkedIn",
      body: "Any tools?",
      source_url: "https://www.linkedin.com/feed/update/urn:li:activity:123/",
    },
  ]);
  assert.equal(call.mock.calls[0].arguments[1].headers["x-api-key"], "test-key");
});

test("Exa Reddit search requires a key and only returns canonical thread URLs", async (t) => {
  const results = [
    {
      url: "https://www.reddit.com/r/tools/comments/ab12/tools/?ref=test",
      title: "Best tool?",
    },
    { url: "https://reddit.com/r/saas/comments/3fc4/help/", text: "Any apps?" },
    { url: "https://reddit.com.evil/r/saas/comments/evil/", text: "Wrong domain" },
    { url: "ftp://reddit.com/r/saas/comments/bad/", text: "Insecure" },
    { url: "https://www.reddit.com/r/saas/", title: "Not a post" },
    { url: "https://reddit.com/r/saas/comments/empty/", text: "   " },
  ];
  const call = t.mock.method(globalThis, "fetch", async () => Response.json({ results }));
  delete process.env.EXA_API_KEY;
  await assert.rejects(searchExa("Reddit", "tools"), /EXA_API_KEY/);
  process.env.EXA_API_KEY = " ";
  await assert.rejects(searchExa("LinkedIn", "tools"), /EXA_API_KEY/);
  assert.equal(call.mock.callCount(), 0);

  process.env.EXA_API_KEY = "test-key";
  assert.deepEqual(await searchExa("Reddit", "tools"), [
    {
      platform: "Reddit",
      source_url: "https://www.reddit.com/r/tools/comments/ab12/",
      body: "Best tool?",
    },
    {
      platform: "Reddit",
      source_url: "https://www.reddit.com/r/saas/comments/3fc4/",
      body: "Any apps?",
    },
  ]);
  const [endpoint, init] = call.mock.calls[0].arguments;
  assert.equal(endpoint, "https://api.exa.ai/search");
  assert.deepEqual(JSON.parse(init.body).includeDomains, [
    "reddit.com",
    "www.reddit.com",
    "old.reddit.com",
    "np.reddit.com",
    "redd.it",
  ]);
});

test("Reddit uses Exa directly without credentials and after OAuth 403, never after a 429", async (t) => {
  delete process.env.REDDIT_CLIENT_ID;
  delete process.env.REDDIT_CLIENT_SECRET;
  process.env.EXA_API_KEY = "exa-mock";
  const api = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [{ title: "Help?", url: "https://old.reddit.com/r/test/comments/123/help/" }],
    }),
  );
  const direct = await searchReddit("invoices");
  assert.equal(direct[0].source_url, "https://www.reddit.com/r/test/comments/123/");
  assert.equal(api.mock.callCount(), 1);
  assert.equal(api.mock.calls[0].arguments[0], "https://api.exa.ai/search");
  process.env.REDDIT_CLIENT_ID = "test-id";
  process.env.REDDIT_CLIENT_SECRET = "test-secret";
  api.mock.mockImplementationOnce(async () => Response.json({ access_token: "test-token" }));
  api.mock.mockImplementationOnce(async () => new Response("", { status: 403 }));
  assert.deepEqual(await searchReddit("invoices"), direct);
  assert.equal(api.mock.calls.at(-1).arguments[0], "https://api.exa.ai/search");
  api.mock.mockImplementationOnce(async () => new Response("", { status: 429 }));
  await assert.rejects(searchReddit("invoices"), RateLimit);
});

test("Exa targets founder threads and prioritizes recent requests across searches", async (t) => {
  process.env.EXA_API_KEY = "test-key";
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [
        {
          url: "https://reddit.com/r/SaaS/comments/a/help",
          title: "How do I find customers?",
          publishedDate: "2026-10-01",
        },
        {
          url: "https://www.reddit.com/r/SaaS/comments/a/duplicate",
          title: "How do I find customers?",
          publishedDate: "2026-10-01",
        },
        {
          url: "https://www.reddit.com/r/startups/comments/b/tools",
          title: "Any recommendations?",
          publishedDate: "2026-11-01",
        },
        {
          url: "https://www.reddit.com/r/startups/comments/c/ad",
          title: "Product launch",
          publishedDate: "2026-12-01",
        },
      ],
    }),
  );
  const question = "How do I find my first customers?";
  const rows = await searchExa("Reddit", question, true, 30);
  const params = JSON.parse(mock.mock.calls[0].arguments[1].body);
  assert.equal(params.query, question);
  assert.equal(params.includeDomains.length, 4);
  assert.ok(params.includeDomains.includes("reddit.com/r/SaaS/"));
  assert.ok(Date.parse(params.startPublishedDate) < Date.now());
  assert.deepEqual(
    candidates(rows).map((p) => p.body),
    ["Any recommendations?", "How do I find customers?", "Product launch"],
  );
  const many = Array.from({ length: 40 }, (_, i) => ({
    body: "help?",
    source_url: String(i),
    published: i,
  }));
  assert.equal(candidates(many).length, 30);
  assert.equal(candidates(many)[0].published, 39);
});

test("Reddit and Exa excerpts stay valid for PostgreSQL at a split Unicode letter", async (t) => {
  const text = "𝗳" + "a".repeat(1797) + "𝗹";
  assert.equal(text.slice(0, 1800).isWellFormed(), false);
  process.env.EXA_API_KEY = "test-key";
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [
        { url: "https://linkedin.com/posts/test-activity-123-abc", text },
        { url: "https://linkedin.com/posts/test-activity-124-abc", text: "a\0b\ud835c" },
      ],
    }),
  );
  const [post, dirty] = await searchExa("LinkedIn", "help");
  assert.equal(post.body, text.slice(0, 1799));
  assert.equal(dirty.body, "abc");
  delete process.env.EXA_API_KEY;
  delete process.env.REDDIT_CLIENT_ID;
  mock.mock.mockImplementationOnce(async () =>
    Response.json({
      data: {
        children: [{ kind: "t3", data: { title: text, permalink: "/r/test/comments/123/" } }],
      },
    }),
  );
  assert.equal((await searchReddit("help"))[0].body, post.body);
});

test("Reddit metadata fallback filters unrelated sites and preserves threads against LinkedIn saturation", async (t) => {
  process.env.EXA_API_KEY = "mock";
  const call = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [
        { title: "Help?", url: "https://reddit.com/r/tools/comments/abc/example" },
        { title: "Unrelated", url: "https://example.com" },
      ],
    }),
  );
  const threads = await searchExa("Reddit", "find customers", false, 0, true);
  const params = JSON.parse(call.mock.calls[0].arguments[1].body);
  assert.equal(params.includeDomains, undefined);
  assert.equal(params.contents, undefined);
  assert.match(params.query, /Reddit discussion/);
  assert.equal(threads.length, 1);
  const pool = candidates([
    ...Array.from({ length: 30 }, (_, i) => ({
      platform: "LinkedIn",
      source_url: String(i),
      published: i,
      body: "Any recommendations?",
    })),
    ...threads,
  ]);
  assert.equal(pool.length, 30);
  assert.ok(pool.includes(threads[0]));
});

test("Reddit thread aliases normalize to HTTPS and deduplicate by post ID", async (t) => {
  process.env.EXA_API_KEY = "mock";
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [
        { url: "http://old.reddit.com/r/SaaS/comments/aaa/title/x", title: "Help?" },
        { url: "https://np.reddit.com/r/test/comments/bbb/", highlights: ["Any ideas?"] },
        { url: "https://www.reddit.com/comments/ccc/title", text: "How?" },
        { url: "https://redd.it/aaa", title: "Help?" },
        { url: "https://old.reddit.com.evil.test/comments/abc", title: "wrong" },
      ],
    }),
  );
  const posts = await searchExa("Reddit", "help");
  assert.equal(posts.length, 4);
  assert.deepEqual(
    candidates(posts).map((p) => p.source_url),
    [
      "https://www.reddit.com/r/SaaS/comments/aaa/",
      "https://www.reddit.com/r/test/comments/bbb/",
      "https://www.reddit.com/comments/ccc/",
    ],
  );
});

test("overlapping Exa pages fill a second scan with 30 unseen posts before exhaustion", async (t) => {
  process.env.EXA_API_KEY = "mock";
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const { query, numResults } = JSON.parse(init.body);
    assert.equal(numResults, 30);
    return Response.json({
      results: Array.from({ length: numResults }, (_, i) => ({
        url: "https://linkedin.com/posts/tool-activity-" + (Number(query) + i) + "-slug",
        title: "Which tool?",
      })),
    });
  });
  const pool = (
    await Promise.all(["100", "115", "130"].map((q) => searchExa("LinkedIn", q)))
  ).flat();
  const seen = new Set();
  for (const count of [30, 30, 0]) {
    const fresh = candidates(pool, seen);
    assert.equal(fresh.length, count);
    for (const post of fresh) {
      assert.ok(!seen.has(post.source_url));
      seen.add(post.source_url);
    }
  }
});
