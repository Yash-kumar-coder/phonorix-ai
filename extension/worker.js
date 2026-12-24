import { identity, comment } from "./linkedin.js";
const store = chrome.storage.local;
store.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const endpoint = "https://phonorix-ai.vercel.app/api/extension";
async function api(token, body) {
  const response = await fetch(endpoint, {
    method: body ? "POST" : "GET",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
  });
  if (response.status === 401 && token) await store.clear();
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Expired code or revoked connection. Generate a new code."
        : "Could not confirm with Phonorix. Check your connection.",
    );
  return response.json();
}
async function inject(tabId, func, args = []) {
  const [entry] = await chrome.scripting.executeScript({
    target: { tabId },
    func,
    args,
  });
  return entry.result;
}
function progress(data) {
  return {
    connected: true,
    count: data.count,
    attempts: data.attempts,
    warmup:
      data.phase === 2
        ? "Phase 2 · Product replies"
        : "Phase 1 · Warmup · " +
          data.progress +
          "/" +
          data.target +
          " " +
          data.unit,
  };
}
async function linkedInAccount() {
  const tab = await chrome.tabs
    .create({
      active: false,
      url: "https://www.linkedin.com/feed/",
    })
    .catch(() => {
      throw new Error(
        "Chrome could not open the LinkedIn feed. Check extension permissions.",
      );
    });
  try {
    for (let i = 0; i < 24; i++) {
      await wait(500);
      const current = await chrome.tabs.get(tab.id);
      if (current.status !== "complete") continue;
      if (
        !current.url ||
        !current.url.startsWith("https://www.linkedin.com/feed/")
      )
        throw new Error(
          "Sign in to LinkedIn and complete any security checks in this Chrome profile, then retry.",
        );
      const account = await inject(tab.id, identity).catch(() => {
        throw new Error(
          "Allow Phonorix to access www.linkedin.com in Chrome’s extension settings, then retry.",
        );
      });
      if (account) return account;
    }
    throw new Error(
      "Could not identify your LinkedIn profile. Check that the feed and your personal profile photo are visible.",
    );
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}
async function controls({ action, code }) {
  const { token, note } = await store.get(["token", "note"]);
  if (action === "connect") {
    if (typeof code !== "string" || !/^[a-f0-9]{64}$/.test(code))
      throw new Error("Use the full code from Settings.");
    if (token) {
      // Revoke in Settings invalidates the saved token before the next poll.
      try {
        await api(token);
      } catch (error) {
        if ((await store.get("token")).token) throw error;
      }
      if ((await store.get("token")).token)
        throw new Error(
          "This Chrome profile is already paired. Revoke the previous connection in Phonorix Settings first.",
        );
    }
    const account = await linkedInAccount();
    const data = await api(null, { action, code });
    if (!/^[a-f0-9]{64}$/.test(data.token))
      throw new Error("Phonorix returned an invalid pairing response.");
    await store.set({ account, token: data.token, paused: false }).catch(() => {
      throw new Error(
        "Chrome could not save the connection. Revoke it in Settings, then retry.",
      );
    });
    return progress(data);
  }
  if (!token) return { connected: false };
  if (action === "pause")
    await store.set({ paused: true, pauseRequested: true });
  const data = await api(token, action === "status" ? undefined : { action });
  if (action === "pause" || action === "resume")
    await store.remove("pauseRequested");
  if (
    action === "resume" ||
    (action === "status" &&
      data.paused === false &&
      !(await store.get("pauseRequested")).pauseRequested)
  )
    await store.set({ paused: false, note: "" });
  const { paused } = await store.get("paused");
  return {
    ...progress(data),
    paused: data.paused || paused,
    note: action === "resume" ? "" : note,
  };
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  const dashboard =
    sender.id === chrome.runtime.id &&
    sender.frameId === 0 &&
    sender.origin === "https://phonorix-ai.vercel.app" &&
    /^https:\/\/phonorix-ai\.vercel\.app\/dashboard\/?(?:[?#].*)?$/.test(
      sender.url,
    ) &&
    msg?.action === "connect";
  if (!dashboard && sender.url !== chrome.runtime.getURL("popup.html")) return;
  controls(msg).then(respond, (err) => respond({ error: err.message }));
  return true;
});
async function deliver(token, account, job) {
  const start = Date.now();
  const tab = await chrome.tabs.create({ active: false, url: job.url });
  try {
    for (let i = 0; i < 30; i++) {
      const current = await chrome.tabs.get(tab.id);
      if (current.status === "complete" && current.url) break;
      await wait(500);
    }
    if (job.ticket)
      return await inject(tab.id, comment, [job, account, "metrics"]);
    const ready = await inject(tab.id, comment, [job, account, "prepare"]);
    if (ready !== "ready") return ready;
    await wait(1800 + Math.random() * 1800);
    const remote = await api(token);
    const local = await store.get(["paused", "token"]);
    if (
      local.paused ||
      token !== local.token ||
      remote.paused !== false ||
      Date.now() - start > 45000
    )
      return "Paused";
    return await inject(tab.id, comment, [job, account, "submit"]);
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}
async function tick() {
  const { token, account, paused, pending, pauseRequested } =
    await store.get(null);
  if (!token) return;
  // A lost receipt may be retried. Never replay a click.
  if (pending) {
    await api(token, pending);
    await store.remove("pending");
    return;
  }
  if (pauseRequested) {
    await api(token, { action: "pause" });
    await store.remove("pauseRequested");
    return;
  }
  const data = await api(token);
  if (data.paused !== false) return;
  if (paused) await store.set({ paused: false, note: "" });
  const metrics = !data.job;
  const job = data.job || (await api(token, { action: "metrics-next" })).job;
  if (metrics !== Boolean(job?.ticket)) return;
  if (
    !job ||
    !/^https:\/\/www\.linkedin\.com\/feed\/update\/urn:li:(activity|ugcPost|share):\d+\/$/.test(
      job.url,
    )
  )
    return;
  if (job.ticket) {
    const report = await deliver(token, account, job).catch(
      () => "Check LinkedIn",
    );
    if (!report || typeof report !== "object") {
      await store.set({
        paused: true,
        note: report || "Check LinkedIn",
        pending: { action: "pause" },
      });
      await api(token, { action: "pause" });
      await store.remove("pending");
    } else
      await api(token, {
        action: "metrics-report",
        ticket: job.ticket,
        report,
      });
    return;
  }
  await api(token, { action: "claim", id: job.id, text: job.text });
  const result = await deliver(token, account, job).catch(
    () => "Delivery unconfirmed",
  );
  const posted = result?.posted === true;
  const reason = typeof result === "string" ? result : "Delivery unconfirmed";
  const receipt = posted
    ? { action: "posted", id: job.id, url: result.url }
    : {
        action: reason === "Editor unavailable" ? "failed" : "restricted",
        id: job.id,
        reason,
      };
  await store.set({
    pending: receipt,
    note: posted ? "Last comment verified." : reason,
    ...(receipt.action === "restricted" && { paused: true }),
  });
  await api(token, receipt);
  await store.remove("pending");
}
async function schedule() {
  if (!(await chrome.alarms.get("poll")))
    await chrome.alarms.create("poll", { periodInMinutes: 3 });
}
chrome.runtime.onInstalled.addListener(schedule);
chrome.runtime.onStartup.addListener(schedule);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "poll")
    tick().catch(() =>
      store.set({ note: "Check connection and dashboard before sharing." }),
    );
});
