import test from "node:test";
import assert from "node:assert/strict";
import { linkedIn as comment } from "../extension/linkedin.js";

test("LinkedIn stops on restrictions, wrong account and changed draft", async (t) => {
  const job = {
    url: "https://www.linkedin.com/feed/update/urn:li:activity:42/",
    text: "A useful reply.",
  };
  const photo = {
    src: "https://media.licdn.com/dms/image/v2/own/profile-displayphoto-shrink_100_100/foo",
  };
  let clicked = false;
  const editor = { innerText: "Unapproved edit", getClientRects: () => [{}] };
  const form = {
    closest: () => null,
    querySelector: (q) =>
      q === "img"
        ? photo
        : q.startsWith("button")
          ? {
              getAttribute: () => null,
              click() {
                clicked = true;
              },
            }
          : editor,
  };
  const post = {
    dataset: { urn: "urn:li:activity:42" },
    querySelectorAll: () => [],
    querySelector: () => form,
  };
  globalThis.document = {
    body: { innerText: "Security check" },
    querySelector: (q) => (q.startsWith("header") ? photo : null),
    querySelectorAll: () => [post],
  };
  globalThis.location = new URL(job.url);
  t.after(() => {
    delete globalThis.document;
    delete globalThis.location;
  });
  assert.equal((await comment()).photo, "own");
  assert.equal(await comment(job, "own", "submit"), "LinkedIn warning");
  document.body.innerText = "";
  assert.equal(await comment(job, "other", "submit"), "Identity unverified");
  assert.equal(await comment(job, "own", "submit"), "Editor unavailable");
  assert.equal(clicked, false);
});

test("worker claims first, reports restriction, closes its tab and stays paused", async (t) => {
  const job = {
    url: "https://www.linkedin.com/feed/update/urn:li:activity:42/",
    id: "fixture",
    text: "A useful reply.",
  };
  const state = { token: "local", account: "own" };
  const actions = [];
  let alarm;
  const event = { addListener() {} };
  globalThis.chrome = {
    storage: {
      local: {
        setAccessLevel() {},
        get: async () => state,
        set: async (x) => Object.assign(state, x),
        remove: async (key) => delete state[key],
      },
    },
    alarms: {
      onAlarm: {
        addListener(fn) {
          alarm = fn;
        },
      },
    },
    runtime: { onMessage: event, onStartup: event, onInstalled: event },
    tabs: {
      create: async (opts) => {
        actions.push("open");
        assert.deepEqual(opts, { active: false, url: job.url });
        return { id: 1 };
      },
      get: async () => ({ status: "complete", url: job.url }),
      remove: async () => actions.push("closed"),
    },
    scripting: { executeScript: async () => [{ result: "LinkedIn warning" }] },
  };
  t.after(() => delete globalThis.chrome);
  t.mock.method(globalThis, "fetch", async (_, init) => {
    actions.push(init.body ? JSON.parse(init.body).action : "poll");
    return Response.json(
      actions.includes("restricted") ? { job } : { job, paused: false },
    );
  });
  await import("../extension/worker.js");
  alarm({ name: "poll" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.paused, true);
  alarm({ name: "poll" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(actions, [
    "poll",
    "claim",
    "open",
    "closed",
    "restricted",
    "poll",
  ]);
  actions.length = 0;
  state.account = { member: "42" };
  t.mock.method(globalThis, "setTimeout", (fn) => queueMicrotask(fn));
  chrome.tabs.create = async ({ url }) => ({ id: url === job.url ? 1 : 2 });
  chrome.tabs.get = async (id) => ({
    status: "complete",
    url: id === 1 ? job.url : "https://www.linkedin.com/feed/",
  });
  chrome.scripting.executeScript = async ({
    args: [, account, phase, verified],
  }) => {
    actions.push(phase);
    if (phase === "feed")
      return [{ result: { member: "42", handle: "owner", photo: "own" } }];
    if (!verified) return [{ result: "Identity unverified" }];
    assert.equal(account.handle, "owner");
    return [{ result: phase === "prepare" ? "ready" : { posted: true } }];
  };
  alarm({ name: "poll" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.account.handle, "owner");
  assert.deepEqual(actions, [
    "poll",
    "claim",
    "prepare",
    "feed",
    "closed",
    "prepare",
    "poll",
    "submit",
    "closed",
    "posted",
  ]);
});

test("metrics are read-only, separate reply counts and suppress third-party views", async (t) => {
  const job = {
    url: "https://www.linkedin.com/feed/update/urn:li:activity:42/",
    text: "A useful reply.",
  };
  const photo = {
    src: "https://media.licdn.com/dms/image/v2/own/profile-displayphoto-shrink_100_100/foo",
  };
  const metric = (innerText) => ({
    innerText,
    getClientRects: () => [{}],
    getAttribute: () => null,
  });
  const reply = {
    querySelector: (q) =>
      q === "img"
        ? photo
        : metric(q.includes("reaction") ? "0 likes" : "2 replies"),
    querySelectorAll: () => [metric(job.text)],
  };
  const counts = {
    querySelector: (q) =>
      metric(q.includes("reaction") ? "1,234 reactions" : "4 comments"),
  };
  let owner = false;
  const post = {
    dataset: { urn: "urn:li:activity:42" },
    querySelectorAll: () => [reply],
    querySelector: (q) =>
      q.includes("actor")
        ? owner
          ? { querySelector: (q) => (q === "img" ? photo : null) }
          : null
        : q.includes("social-counts")
          ? counts
          : metric("811 views"),
  };
  globalThis.document = {
    body: { innerText: "" },
    querySelector: (q) => (q.startsWith("header") ? photo : null),
    querySelectorAll: () => [post],
  };
  globalThis.location = new URL(job.url);
  t.after(() => {
    delete globalThis.document;
    delete globalThis.location;
  });
  assert.deepEqual(await comment(job, "own", "metrics"), {
    own: false,
    likes: 1234,
    comments: 4,
    replyLikes: 0,
    replyComments: 2,
    views: null,
  });
  owner = true;
  assert.equal((await comment(job, "own", "metrics")).views, 811);
  document.body.innerText = "Security check";
  assert.equal(await comment(job, "own", "metrics"), "LinkedIn warning");
});

test("Photo-free pairing uses only self links and signed-in metadata", async (t) => {
  globalThis.location = new URL("https://www.linkedin.com/feed/");
  const nodes = new Map();
  globalThis.document = {
    querySelector: (q) => [...nodes].find(([key]) => q.includes(key))?.[1],
    querySelectorAll: (q) =>
      [...nodes].filter(([key]) => q.includes(key)).map(([, node]) => node),
  };
  t.after(() => {
    delete globalThis.location;
    delete globalThis.document;
  });
  nodes.set("article a", { href: "/in/stranger/" });
  assert.equal(await comment(), null);
  nodes.set(".profile-card-profile-link", {
    href: "/in/Solo-Founder/?trk=test",
  });
  assert.equal((await comment()).handle, "solo-founder");
  nodes.clear();
  nodes.set("header nav", { href: "/in/me/" });
  nodes.set('nav a[data-test-id="profile-link"]', { href: "/in/founder/" });
  assert.equal((await comment()).handle, "founder");
  nodes.clear();
  nodes.set('meta[name="memberId"]', { content: "123" });
  assert.equal((await comment()).member, "123");
  nodes.clear();
  nodes.set(".feed-identity-module,", {
    querySelector: () => ({ textContent: "Founder" }),
  });
  assert.deepEqual(await comment(), { partial: true });
  nodes.clear();
  globalThis.location = new URL("https://www.linkedin.com/in/me/");
  nodes.set('meta[property="og:url"]', {
    content: "https://www.linkedin.com/in/self/",
  });
  const self = () => comment(null, null, "self");
  assert.equal((await self()).handle, "self");
  assert.equal(await comment(), null);
  nodes.clear();
  globalThis.location = new URL("https://www.linkedin.com/in/real-member/");
  assert.equal((await self()).handle, "real-member");
  nodes.set("header nav", { href: "/in/someone-else/" });
  assert.equal((await self()).error, "LI_CONFLICT");
  location.pathname = "/login";
  assert.equal((await self()).error, "LI_SIGN_IN");
  location.pathname = "/checkpoint/";
  assert.equal((await self()).error, "LI_CHECKPOINT");
});

test("Canonical LinkedIn handles accept localized URLs and reject lookalike hosts", async (t) => {
  const link = {};
  globalThis.location = new URL("https://www.linkedin.com/feed/");
  globalThis.document = {
    querySelector: () => null,
    querySelectorAll: () => [link],
  };
  t.after(() => {
    delete globalThis.location;
    delete globalThis.document;
  });
  for (const href of [
    "https://in.linkedin.com/in/Fo%75nder/?trk=x",
    "https://linkedin.com/in/FOUNDER",
    "/in/founder/",
  ]) {
    link.href = href;
    assert.equal((await comment()).handle, "founder");
  }
  for (const href of [
    "https://in.linkedin.com.example.org/in/founder",
    "/in/a%2Fb/",
    "/in/me/",
  ]) {
    link.href = href;
    assert.equal(await comment(), null);
  }
});

test("Recheck upgrades a partial identity with matching evidence only", async () => {
  const upgrade = (saved, current) => comment(null, saved, "upgrade", current);
  const fresh = { member: "123", handle: "founder", photo: "img" };
  for (const saved of [
    { member: "123" },
    { handle: "123" },
    { handle: "founder" },
    { photo: "img" },
  ]) {
    const result = await upgrade(saved, fresh);
    assert.equal(result.handle, "founder");
    assert.equal(result.member, "123");
    assert.equal(result.partial, false);
  }
  assert.equal(await upgrade({ partial: true }, fresh), "Identity unverified");
  assert.equal(
    await upgrade({ handle: "456" }, { handle: "founder" }),
    "Identity unverified",
  );
  assert.equal(
    await upgrade(
      { handle: "founder", photo: "img" },
      { handle: "wrong", photo: "img" },
    ),
    "Account mismatch. Expected @founder, detected @wrong",
  );
  assert.equal(
    await upgrade(fresh, { member: "456", handle: "wrong" }),
    "Account mismatch. Expected @founder, detected @wrong",
  );
});

test("Reverified session still requires the approved account in the editor", async (t) => {
  const job = {
    url: "https://www.linkedin.com/feed/update/urn:li:activity:42/",
    text: "Approved",
  };
  const account = { handle: "owner" };
  let href = "/in/other";
  const editor = { innerText: "", focus() {}, getClientRects: () => [{}] };
  const form = {
    closest: () => null,
    querySelector: (q) =>
      q.includes("contenteditable")
        ? editor
        : q.includes("/in/")
          ? { href }
          : null,
  };
  const post = {
    dataset: { urn: "urn:li:activity:42" },
    querySelectorAll: () => [],
    querySelector: () => form,
  };
  globalThis.location = new URL(job.url);
  globalThis.document = {
    body: { innerText: "" },
    querySelector: () => null,
    querySelectorAll: (q) => (q.startsWith("main") ? [post] : []),
    execCommand: (_, __, text) => (editor.innerText = text),
  };
  t.after(() => {
    delete globalThis.location;
    delete globalThis.document;
  });
  assert.equal(await comment(job, account, "prepare"), "Identity unverified");
  assert.equal(
    await comment(job, account, "prepare", true),
    "Account mismatch. Expected @owner, detected @other",
  );
  href = undefined;
  assert.equal(
    await comment(job, account, "prepare", true),
    "Identity unverified",
  );
  assert.equal(editor.innerText, "");
  href = "https://uk.linkedin.com/in/OWN%65R/";
  assert.equal(await comment(job, account, "prepare", true), "ready");
  assert.equal(editor.innerText, job.text);
});
