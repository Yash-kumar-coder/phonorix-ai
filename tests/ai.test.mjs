import assert from "node:assert/strict";
import test from "node:test";
import { queries, score, draft, scoringModels } from "../lib/scanner/ai.ts";

const product = {
  user_id: "private-id",
  url: "https://private.example",
  description: "Track invoices for freelancers",
  audience: "Freelancers",
  problem: "Late payments",
  keywords: "invoice tracker, payments",
};
const post = {
  platform: "Reddit",
  body: "Looking for a tracker. Email me at private@example.com",
  source_url: "https://www.reddit.com/r/example/comments/abc/",
};
function result(value) {
  return Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }],
  });
}

test("AI selection, keyword fallback, score validation and safe drafting", async (t) => {
  const call = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected fetch");
  });
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  const fallback = await queries(product);
  assert.equal(fallback.length, 3);
  assert.match(fallback[0], /Late payments/);
  assert.match(fallback[1], /invoice tracker.*recommendations/);
  assert.match(fallback[2], /Freelancers struggling/);
  await assert.rejects(score(product, [post]), /GEMINI_API_KEY/);
  await assert.rejects(draft(product, post), /OPENAI_API_KEY/);
  assert.equal(call.mock.callCount(), 0);

  process.env.GEMINI_API_KEY = "test-gemini";
  process.env.OPENAI_API_KEY = "test-openai";
  const phrases = [
    "How do I track invoices?",
    "Any app recommendations?",
    "Late payments, what worked for you?",
  ];
  call.mock.mockImplementationOnce(async () => result({ queries: phrases }));
  assert.deepEqual(await queries(product), phrases);
  call.mock.mockImplementationOnce(async () => result({ scores: [49, 50] }));
  assert.deepEqual(await score(product, [post, post]), [49, 50]);
  const [url, init] = call.mock.calls.at(-1).arguments;
  assert.equal(new URL(url).hostname, "generativelanguage.googleapis.com");
  assert.equal(init.headers.Authorization, "Bearer test-gemini");
  assert.doesNotMatch(init.body, /private|reddit\.com|test-gemini/);
  assert.equal(JSON.parse(init.body).model, "gemini-3.5-flash-lite");
  for (const scores of [[], [101], [-1], [75.1], ["80"], [0, 1]]) {
    call.mock.mockImplementationOnce(async () => result({ scores }));
    await assert.rejects(score(product, [post]), /invalid/);
  }
  call.mock.mockImplementationOnce(async () => result({ reply: "https://spam.example" }));
  await assert.rejects(draft(product, post), /link/);
  assert.equal(JSON.parse(call.mock.calls.at(-1).arguments[1].body).model, "gemini-3.5-flash-lite");

  delete process.env.GEMINI_API_KEY;
  const reply = "Start with a spreadsheet of due dates.";
  call.mock.mockImplementationOnce(async () => result({ reply }));
  assert.equal(await draft(product, post), reply);
  const [openai, request] = call.mock.calls.at(-1).arguments;
  assert.equal(new URL(openai).hostname, "api.openai.com");
  assert.equal(JSON.parse(request.body).model, "gpt-6.2-sol");
  call.mock.mockImplementation(async () => new Response("private", { status: 429 }));
  assert.deepEqual(await queries(product), fallback);
  await assert.rejects(draft(product, post), /HTTP 429/);
});

test("Gemini catalog, retry and fallback after 503", async (t) => {
  process.env.GEMINI_API_KEY = "mock";
  const calls = t.mock.method(globalThis, "fetch", async () => result({ scores: [55] }));
  calls.mock.mockImplementationOnce(async () =>
    Response.json({
      models: [
        { name: "models/gemini-3.8-flash", supportedGenerationMethods: ["generateContent"] },
      ],
    }),
  );
  assert.deepEqual(await scoringModels(), ["gemini-3.8-flash"]);
  for (let i = 0; i < 2; i++)
    calls.mock.mockImplementationOnce(async () => new Response("", { status: 503 }), i + 1);
  assert.deepEqual(await score(product, [post]), [55]);
  assert.deepEqual(
    calls.mock.calls.slice(1).map((c) => JSON.parse(c.arguments[1].body).model),
    ["gemini-3.5-flash-lite", "gemini-3.5-flash-lite", "gemini-3.8-flash"],
  );
  calls.mock.mockImplementation(async () => new Response("", { status: 503 }));
  await assert.rejects(score(product, [post]), /Scoring unavailable.*503/);
});

test("draft starts with Flash-Lite and retries twice before Flash, isolating persistent failures", async (t) => {
  process.env.GEMINI_API_KEY = "mock";
  const attempts = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const req = JSON.parse(init.body);
    const body = JSON.parse(req.messages[1].content).posts[0].body;
    if (body === "bad") return new Response("", { status: 503 });
    attempts.push(req.model);
    return attempts.length < 3
      ? new Response("", { status: 503 })
      : result({ reply: "Try setting a reminder." });
  });
  const outcomes = await Promise.allSettled([
    draft(product, { ...post, body: "bad" }),
    draft(product, post),
  ]);
  assert.equal(outcomes[0].status, "rejected");
  assert.match(outcomes[0].reason.message, /Drafting unavailable.*(gemini-3\.5-flash-lite HTTP 503.*){3}gemini-3\.8-flash HTTP 503/);
  assert.equal(outcomes[1].value, "Try setting a reminder.");
  assert.deepEqual(attempts, [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash-lite",
  ]);
});
