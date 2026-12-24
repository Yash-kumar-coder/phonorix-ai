import { linkedIn } from "./linkedin.js";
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
async function linkedInAccount(rechecking = false) {
  const tab = await chrome.tabs
    .create({ active: false, url: "https://www.linkedin.com/feed/" })
    .catch(() => {
      throw new Error(
        "[LI_TAB] Chrome could not open LinkedIn. Check extension permissions.",
      );
    });
  const errors = {
    LI_SIGN_IN: "Sign in to LinkedIn in this Chrome profile, then retry.",
    LI_CHECKPOINT: "Complete LinkedIn’s security check before reconnecting.",
    LI_CONFLICT:
      "LinkedIn returned conflicting account details. Check the active account and retry.",
  };
  let fallback;
  try {
    for (const phase of ["feed", "self"]) {
      if (phase === "self")
        await chrome.tabs.update(tab.id, {
          url: "https://www.linkedin.com/in/me/",
        });
      for (let i = 0; i < 12; i++) {
        await wait(500);
        const current = await chrome.tabs.get(tab.id);
        if (current.status !== "complete" || !current.url) continue;
        const url = new URL(current.url);
        if (url.origin !== "https://www.linkedin.com") continue;
        if (/^\/(login|uas|authwall|signup)(\/|$)/i.test(url.pathname))
          throw new Error("[LI_SIGN_IN] " + errors.LI_SIGN_IN);
        if (/^\/(checkpoint|challenge|captcha)(\/|$)/i.test(url.pathname))
          throw new Error("[LI_CHECKPOINT] " + errors.LI_CHECKPOINT);
        const result = await inject(tab.id, linkedIn, [
          null,
          null,
          phase,
        ]).catch(() => {
          throw new Error(
            "[LI_ACCESS] Allow Phonorix to access www.linkedin.com in Chrome’s extension settings.",
          );
        });
        if (result?.error)
          throw new Error("[" + result.error + "] " + errors[result.error]);
        if (
          result?.member &&
          fallback?.member &&
          result.member !== fallback.member
        )
          throw new Error("[LI_CONFLICT] " + errors.LI_CONFLICT);
        if (
          result?.handle &&
          fallback?.handle &&
          result.handle !== fallback.handle &&
          /^\d+$/.test(result.handle) === /^\d+$/.test(fallback.handle)
        )
          throw new Error("[LI_CONFLICT] " + errors.LI_CONFLICT);
        if (
          result?.handle &&
          (phase === "self" ||
            ((!rechecking || result.photo) && !/^\d+$/.test(result.handle)))
        )
          return {
            ...fallback,
            ...result,
            alias:
              result.alias ||
              (fallback?.handle !== result.handle
                ? fallback?.handle
                : undefined),
            member: result.member || fallback?.member,
            photo: result.photo || fallback?.photo,
            partial: false,
          };
        if (result?.member || result?.photo || result?.handle) {
          if (!fallback?.handle || result.handle) fallback = result;
        } else if (result?.partial) fallback ||= result;
        if (phase === "feed" && i >= 5) break;
      }
    }
    if (fallback) return fallback;
    throw new Error(
      "[LI_SESSION] No signed-in session could be verified. Open your LinkedIn feed, check the account and retry.",
    );
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}
const partialNote =
  "[LI_PARTIAL] Connected. Posting is paused until LinkedIn shows a profile identifier. Open your profile and click Resume in the extension to verify it.";
async function controls({ action, code, confirmHandle }) {
  const { token, note, account } = await store.get([
    "token",
    "note",
    "account",
  ]);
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
    await store
      .set({
        account,
        token: data.token,
        paused: !!account.partial,
        pauseRequested: !!account.partial,
        note: account.partial ? partialNote : "",
      })
      .catch(() => {
        throw new Error(
          "Chrome could not save the connection. Revoke it in Settings, then retry.",
        );
      });
    if (account.partial) {
      await api(data.token, { action: "pause" })
        .then(() => store.remove("pauseRequested"))
        .catch(() => {}); // tick retries if offline
      return {
        ...progress(data),
        partial: true,
        paused: true,
        note: partialNote,
      };
    }
    return progress(data);
  }
  if (!token) return { connected: false };
  if (account?.partial && action === "resume") {
    const fresh = await linkedInAccount();
    if (!fresh.handle) throw new Error(partialNote);
    if (confirmHandle !== fresh.handle) return { confirmHandle: fresh.handle };
    if ((await store.get("token")).token !== token)
      throw new Error("Connection changed. Retry.");
    await store.set({ account: fresh });
  }
  if (action === "pause")
    await store.set({ paused: true, pauseRequested: true });
  const data = await api(token, action === "status" ? undefined : { action });
  if (action === "pause" || action === "resume")
    await store.remove("pauseRequested");
  if (
    action === "resume" ||
    (!account?.partial &&
      action === "status" &&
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
  controls(msg).then(respond, (err) =>
    respond({
      error:
        msg.action === "connect" && !err.message.startsWith("[LI_")
          ? "[PAIR_FAILED] " + err.message
          : err.message,
    }),
  );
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

    let verified = false;
    const phase = job.ticket ? "metrics" : "prepare";
    let ready = await inject(tab.id, linkedIn, [job, account, phase]);
    // Retry only before inserting text. Never repeat a submission.
    if (ready === "Identity unverified") {
      const fresh = await linkedInAccount(true).catch(() => null);
      if (!fresh) return ready;
      const upgraded = await linkedIn(null, account, "upgrade", fresh);
      if (typeof upgraded === "string") return upgraded;
      if ((await store.get("token")).token !== token) return "Paused";
      account = upgraded;
      await store.set({ account });
      verified = true;
      ready = await inject(tab.id, linkedIn, [job, account, phase, verified]);
    }
    if (job.ticket || ready !== "ready") return ready;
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
    return await inject(tab.id, linkedIn, [job, account, "submit", verified]);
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
  if (account?.partial) return;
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
