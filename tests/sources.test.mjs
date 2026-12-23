import test from "node:test";
import assert from "node:assert/strict";
import { postReddit, RateLimit, searchLinkedIn, searchReddit } from "../lib/scanner/sources.ts";

test("Reddit public and OAuth search, provider throttling and explicit posting", async (t) => {
  delete process.env.REDDIT_CLIENT_ID;
  delete process.env.REDDIT_CLIENT_SECRET;
  delete process.env.REDDIT_USER_TOKEN;
  const post = { title: "Best tool?", permalink: "/r/tools/comments/ab12/tools/" };
  const listing = Response.json({
    data: {
      children: [post, { ...post, locked: true }, { ...post, permalink: "//evil.example" }].map(
        (data) => ({ kind: "t3", data }),
      ),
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
  requests.mock.mockImplementationOnce(async () => Response.json({ access_token: "app-only" }));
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
  process.env.EXA_API_KEY = "test-key";
  const call = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      results: [
        "https://www.linkedin.com/posts/name_tools-activity-123-abCD?utm_source=test",
        "https://linkedin.com.evil/posts/name-activity-123",
        "https://linkedin.com/in/person",
      ].map((url) => ({ url, text: "Any tools?" })),
    }),
  );
  assert.deepEqual(await searchLinkedIn("tools"), [
    {
      platform: "LinkedIn",
      body: "Any tools?",
      source_url: "https://www.linkedin.com/feed/update/urn:li:activity:123/",
    },
  ]);
  assert.equal(call.mock.calls[0].arguments[1].headers["x-api-key"], "test-key");
});
