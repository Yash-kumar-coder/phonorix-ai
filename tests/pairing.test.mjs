import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const origin = "https://phonorix-ai.vercel.app";
const code = "a".repeat(64);

test("dashboard bridge detects on localhost but only pairs from the production top window", async () => {
  const source = readFileSync("extension/dashboard.js", "utf8");
  let calls = 0;
  function install(site) {
    const dataset = {};
    const window = {
      dispatchEvent() {},
      addEventListener(name, fn) {
        this[name] = fn;
      },
    };
    window.top = window;
    const runtime = {
      getManifest: () => ({ version: "0.5.0" }),
      sendMessage: async (msg) => {
        assert.deepEqual({ ...msg }, { action: "connect", code });
        calls++;
        return { connected: true, token: "must never leave Chrome" };
      },
    };
    runInNewContext(source, {
      window,
      Event,
      document: { documentElement: { dataset } },
      location: { origin: site, pathname: "/dashboard" },
      chrome: { runtime },
    });
    assert.equal(dataset.phonorixExtension, "0.5.0");
    return window;
  }
  assert.equal(install("http://localhost:3000").message, undefined);
  const window = install(origin);
  const replies = [];
  const port = { postMessage: (msg) => replies.push(msg), close() {} };
  const request = {
    origin,
    source: window,
    data: "phonorix-pair",
    ports: [port],
  };
  window.message({ ...request, origin: origin + ".example.org" });
  window.message({ ...request, source: {} });
  assert.equal(port.onmessage, undefined);
  window.message(request);
  assert.equal(replies[0], "ready");
  await port.onmessage({ data: code });
  assert.equal(calls, 1);
  assert.equal(port.onmessage, null);
  assert.deepEqual({ ...replies[1] }, { connected: true });
});

test("pairing checks sender, LinkedIn session and storage without returning secrets", async (t) => {
  let receive,
    closed = 0,
    loggedIn = false,
    redirected = false,
    haveHandle = true;
  t.mock.method(globalThis, "setTimeout", (fn) => queueMicrotask(fn));
  const state = {};
  const event = { addListener() {} };
  globalThis.chrome = {
    runtime: {
      id: "fixture",
      getURL: (path) => "chrome-extension://fixture/" + path,
      onMessage: { addListener: (fn) => (receive = fn) },
      onInstalled: event,
      onStartup: event,
    },
    storage: {
      local: {
        setAccessLevel() {},
        remove: async (key) => delete state[key],
        get: async () => ({ ...state }),
        set: async (data) => Object.assign(state, data),
      },
    },
    alarms: { onAlarm: event },
    tabs: {
      create: async (opts) => {
        assert.equal(opts.active, false);
        redirected = false;
        return { id: 4 };
      },
      update: async (id, opts) => {
        assert.equal(id, 4);
        assert.equal(opts.url, "https://www.linkedin.com/in/me/");
        redirected = true;
      },
      get: async () => ({
        status: "complete",
        url:
          "https://www.linkedin.com/" +
          (redirected ? "in/own/" : loggedIn ? "feed/" : "login"),
      }),
      remove: async () => closed++,
    },
    scripting: {
      executeScript: async () => [
        {
          result:
            redirected && haveHandle ? { handle: "own" } : { partial: true },
        },
      ],
    },
  };
  t.after(() => delete globalThis.chrome);
  const api = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, origin + "/api/extension");
    if (JSON.parse(init.body).action === "resume")
      return Response.json({ paused: false });
    if (JSON.parse(init.body).action === "pause")
      return Response.json({ paused: true });
    assert.deepEqual(JSON.parse(init.body), { action: "connect", code });
    return Response.json({ token: "b".repeat(64) });
  });
  await import("../extension/worker.js");
  const sender = {
    id: "fixture",
    origin,
    url: origin + "/dashboard",
    frameId: 0,
  };
  const msg = { action: "connect", code };
  for (const invalid of [
    { id: "other" },
    { frameId: 2 },
    { origin: "http://localhost" },
    { url: origin + "/demo" },
  ]) {
    assert.equal(
      receive(msg, { ...sender, ...invalid }, assert.fail),
      undefined,
    );
  }
  assert.equal(receive({ action: "resume" }, sender, assert.fail), undefined);
  const pair = () => new Promise((resolve) => receive(msg, sender, resolve));
  assert.match((await pair()).error, /\[LI_SIGN_IN\] Sign in to LinkedIn/);
  assert.equal(api.mock.callCount(), 0);
  loggedIn = true;
  const result = await pair();
  assert.equal(result.connected, true);
  assert.equal(result.token, undefined);
  assert.equal(state.token, "b".repeat(64));
  assert.equal(state.account.handle, "own");
  assert.equal(closed, 2);
  delete state.token;
  haveHandle = false;
  const partial = await pair();
  assert.equal(partial.connected, true);
  assert.match(partial.note, /LI_PARTIAL/);
  assert.equal(state.paused, true);
  assert.equal(state.pauseRequested, undefined);
  assert.equal(api.mock.callCount(), 3);
  haveHandle = true;
  const resume = (confirmHandle) =>
    new Promise((resolve) =>
      receive(
        { action: "resume", confirmHandle },
        { url: chrome.runtime.getURL("popup.html") },
        resolve,
      ),
    );
  assert.deepEqual(await resume(), { confirmHandle: "own" });
  assert.equal(state.paused, true);
  assert.equal((await resume("own")).paused, false);
  assert.equal(state.account.handle, "own");
});
