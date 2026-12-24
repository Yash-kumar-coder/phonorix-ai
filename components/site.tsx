"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- Full navigation resets the standalone Muse pages and their animation loops. */
import "../app/style.css";
import { browserClient } from "../lib/auth/browser";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { motion, MotionConfig } from "motion/react";
import {
  ArrowRight,
  ArrowLeft,
  ListFilter,
  Copy,
  ChevronDown,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  MousePointerClick,
  Menu,
  Radio,
  Check,
  X,
  Pencil,
  ShieldCheck,
  Sparkles,
  LockKeyhole,
  Inbox,
  ChartColumn,
  TrendingUp,
  Download,
  Package,
  Settings,
  Users,
} from "lucide-react";
import { Button } from "./ui/button";
import { platforms, type Reply, type Totals } from "../lib/scanner";
import { WaitlistAdmin } from "./waitlist";

function Logo() {
  return (
    <a href="/" className="logo" aria-label="phonorix ai">
      <Image
        src="/phonorix-logo.png"
        width={113}
        height={46}
        alt="phonorix ai"
        unoptimized
      />{" "}
    </a>
  );
}
function Badge({ i }: { i: number }) {
  return (
    <span className={"badge b" + i} role="img" aria-label={platforms[i]}>
      {i === 1 ? (
        "in"
      ) : (
        <svg viewBox="0 0 32 32" fill="white">
          <path
            stroke="white"
            strokeWidth="1.5"
            fill="none"
            d="m16 13 2-7 6 1"
          />
          <circle cx="24" cy="7" r="2.3" />
          <circle cx="6" cy="16" r="3.2" />
          <circle cx="26" cy="16" r="3.2" />
          <ellipse cx="16" cy="19" rx="11" ry="7.6" />
          <g fill="#ff4500">
            <circle cx="12" cy="18" r="1.7" />
            <circle cx="20" cy="18" r="1.7" />
          </g>
          <path
            d="M12 22q4 3 8 0"
            fill="none"
            stroke="#ff4500"
            strokeWidth="1.2"
          />
        </svg>
      )}
    </span>
  );
}
const baseTabs = [
  "Approval Replies",
  "Activity",
  "Product",
  "Settings",
  "Engagement",
];
const fields = [
  "Name",
  "One-line description",
  "Who it is for",
  "Problem",
  "URL",
  "Competitors",
  "Keywords",
];
const metrics = ["Views", "Likes", "Comments", "Shares", "Link clicks"];
const states = {
  pending: "Needs approval",
  approved: "Approved",
  rejected: "Rejected",
  posted: "Posted",
};
type Status = keyof typeof states;
const counts = Object.keys(states) as Status[];
function sum(rows: Totals[], status: Status) {
  return rows.reduce((total, row) => total + row[status], 0);
}
async function request(path: string, body = {}) {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (typeof result.message === "string")
      return { ok: response.ok, message: result.message as string };
  } catch {
    // A dropped connection can leave a Reddit submission unconfirmed.
  }
  return {
    ok: false,
    message:
      path === "/api/reddit"
        ? "No confirmation received. Check Reddit before trying again."
        : "Could not confirm the scan. Check your connection and reload.",
  };
}
const production = "https://phonorix-ai.vercel.app";
function pairWithChrome(code: string) {
  return new Promise<{ error?: string; notice?: string }>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    let ready = false;
    let timeout = setTimeout(
      () =>
        finish(
          "[PAIR_BRIDGE] No response from the extension. Reload it in Chrome and refresh the dashboard.",
        ),
      3000,
    );
    function finish(error?: string, notice?: string) {
      clearTimeout(timeout);
      port1.close();
      resolve({ error, notice });
    }
    port1.onmessage = ({ data }) => {
      if (!ready && data === "ready") {
        ready = true;
        clearTimeout(timeout);
        timeout = setTimeout(
          () =>
            finish(
              "[PAIR_TIMEOUT] Chrome did not finish pairing. Refresh status and check your LinkedIn sign-in.",
            ),
          35000,
        );
        port1.postMessage(code);
      } else
        finish(
          ready && data?.connected === true
            ? undefined
            : data?.error || "[PAIR_BRIDGE] Chrome could not confirm pairing.",
          data?.notice,
        );
    };
    window.postMessage("phonorix-pair", production, [port2]);
  });
}
function ExtensionSettings({ banner }: { banner?: () => void }) {
  const [version, setVersion] = useState("");
  useEffect(() => {
    const detect = () =>
      setVersion(document.documentElement.dataset.phonorixExtension || "");
    detect();
    window.addEventListener("phonorix-installed", detect);
    return () => window.removeEventListener("phonorix-installed", detect);
  }, []);
  const [connected, setConnected] = useState<boolean>();
  const [copied, setCopied] = useState(false);
  const [pair, setPair] = useState<{ code: string; expiresAt: string }>();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<"generate" | "revoke">();
  const [pending, setPending] = useState("");
  const busy = !!pending;
  const requestId = useRef(0);
  const saving = useRef(false);
  useEffect(() => {
    if (!pair) return;
    const timer = setTimeout(
      () => {
        setPair(undefined);
        setError("This code expired. Generate a new code.");
      },
      Math.max(0, Date.parse(pair.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [pair]);
  const [warm, setWarm] = useState<{
    today: number;
    paused: boolean;
    phase: number;
    unit: string;
    progress: number;
    target: number;
  }>();
  async function change(
    action:
      | "generate"
      | "connect"
      | "revoke"
      | "status"
      | "target"
      | "advance"
      | "pause"
      | "resume",
    fields?: FormData,
  ) {
    if (saving.current) return;
    if (
      action === "connect" &&
      (location.origin !== production || window !== window.top)
    ) {
      setError(
        "One-click pairing is only available at phonorix-ai.vercel.app/dashboard.",
      );
      return;
    }
    const replace = action === "generate" && connected === true;
    if ((replace || action === "revoke") && confirm !== action) {
      setConfirm(action);
      return;
    }
    const current = ++requestId.current;
    if (action !== "status") {
      saving.current = true;
      setPending(action);
      setError("");
      setConfirm(undefined);
    }
    async function refreshConnection() {
      const result = await browserClient()?.rpc("dashboard_extension", {
        p_action: action === "connect" ? "status" : action,
      });
      if (current !== requestId.current) return;
      if (!result?.data || result.error) throw new Error();
      const data = result.data;
      setConnected(data.connected);
      setWarm(data.connected ? data : undefined);
      if (data.connected) setPair(undefined);
      if (action === "connect" && !data.connected)
        setError(
          "Chrome replied, but the account is still disconnected. Refresh status and retry.",
        );
    }
    try {
      if (["status", "pause", "resume"].includes(action)) {
        await refreshConnection();
        return;
      }
      const res = await fetch("/api/extension", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          action: action === "connect" ? "generate" : action,
          replace,
          ...(fields && {
            unit: fields.get("unit"),
            target: Number(fields.get("target")),
          }),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          res.status === 401
            ? "Your session expired. Sign in again to continue."
            : data?.message || "Extension request failed. Please try again.",
        );
        return;
      }
      if (action === "generate" || action === "connect") {
        if (
          typeof data?.code !== "string" ||
          !/^[a-f0-9]{64}$/.test(data.code) ||
          !Number.isFinite(Date.parse(data.expiresAt))
        )
          throw new Error();
        if (action === "connect") {
          setPair(undefined);
          const { error, notice } = await pairWithChrome(data.code);
          if (error) setError(error);
          else {
            await refreshConnection();
            if (notice) setError(notice);
          }
          return;
        }
        setPair(data);
      } else setPair(undefined);
      setConnected(!!data.connected);
      setCopied(false);
      setWarm(data.connected ? { ...data, today: warm?.today } : undefined);
    } catch {
      if (current === requestId.current)
        setError(
          action === "connect"
            ? "Could not confirm pairing with Phonorix. Check your connection and refresh status."
            : action === "generate"
              ? "Could not confirm code generation. Check your connection and try again."
              : action === "status"
                ? "Could not refresh the extension status. Check your connection and sign-in."
                : "Could not update the extension. Refresh status and retry.",
        );
    } finally {
      if (action !== "status") {
        saving.current = false;
        setPending("");
      }
    }
  }
  useEffect(() => {
    void change("status");
    const check = () => {
      if (!document.hidden) void change("status");
    };
    window.addEventListener("focus", check);
    const timer = setInterval(check, 30000);
    return () => {
      window.removeEventListener("focus", check);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (banner)
    return connected === false ? (
      <div className="extension-banner">
        <span>Send approved LinkedIn replies from Chrome.</span>
        <Button variant="outline" onClick={banner}>
          Add Extension
        </Button>
      </div>
    ) : null;
  return (
    <>
      <h2>Add Extension</h2>
      <Button asChild className="my-3 min-h-12 w-full sm:w-fit">
        <a download href="/phonorix-extension.zip">
          <Download />
          Download Extension
        </a>
      </Button>
      <ol className="list-decimal pl-5 space-y-2 mb-4 text-sm">
        <li>Download and unzip the extension.</li>
        <li>
          Open <strong>chrome://extensions</strong>, enable Developer mode and
          choose Load unpacked. Select the unzipped folder.
        </li>
        <li>
          Refresh this page, check that you’re signed into your own LinkedIn
          account in this Chrome profile, then click Connect extension.
        </li>
      </ol>
      <p>
        Only Approve &amp; post queues a comment. Up to 10 attempts per 24
        hours, at least 15 minutes apart. LinkedIn may restrict accounts for
        automation. Use manual sharing where required.
      </p>
      <p role="status">
        {pending === "connect" ? (
          "Checking LinkedIn and connecting…"
        ) : pending === "generate" ? (
          "Generating code…"
        ) : pair ? (
          <>
            Single-use code · Expires at{" "}
            <time dateTime={pair.expiresAt}>
              {new Date(pair.expiresAt).toLocaleTimeString()}
            </time>
          </>
        ) : connected === undefined ? (
          "Checking connection…"
        ) : connected ? (
          warm?.paused ? (
            "Connected · Paused"
          ) : (
            "Connected"
          )
        ) : version ? (
          "Installed · Not connected"
        ) : (
          "Not installed"
        )}
        {version && <small> · v{version}</small>}
      </p>
      {connected === false && version && (
        <Button
          className="mb-3"
          disabled={busy}
          aria-busy={pending === "connect"}
          onClick={() => change("connect")}
        >
          {pending === "connect" ? "Connecting…" : "Connect extension"}
        </Button>
      )}
      {error && (
        <p role="alert" className="font-semibold">
          {error}
        </p>
      )}
      {confirm && (
        <div className="extension-banner">
          <span>
            This disconnects the previous extension, resets warmup and cancels
            queued jobs. A submission in progress may complete.
          </span>
          <Button variant="outline" onClick={() => setConfirm(undefined)}>
            Cancel
          </Button>
          <Button onClick={() => change(confirm)}>
            {confirm === "generate" ? "Replace connection" : "Confirm revoke"}
          </Button>
        </div>
      )}
      {warm && (
        <div className="extension-banner">
          <strong>{warm.today ?? "—"} posted today · LinkedIn (UTC)</strong>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => change(warm.paused ? "resume" : "pause")}
          >
            {warm.paused ? "Resume" : "Pause"}
          </Button>
        </div>
      )}
      {!connected && (
        <p>
          Manual fallback · Generate a code and paste it into the Phonorix
          popup.
        </p>
      )}
      {pair && (
        <div className="flex gap-2 mb-3">
          <input
            className="min-w-0 flex-1 border rounded-lg px-2"
            aria-label="Single-use connect code"
            readOnly
            value={pair.code}
            onFocus={(e) => e.target.select()}
          />
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(pair.code);
                setError("");
                setCopied(true);
              } catch {
                setError(
                  "Clipboard unavailable. Select and copy the code manually.",
                );
              }
            }}
          >
            {copied ? "Copied" : "Copy code"}
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy || !!pair || !!confirm}
          aria-busy={pending === "generate"}
          onClick={() => change("generate")}
        >
          {pending === "generate" ? "Generating…" : "Generate code"}
        </Button>
        <Button
          disabled={busy}
          variant="outline"
          onClick={() => change("revoke")}
        >
          Revoke
        </Button>
        <Button
          disabled={busy}
          variant="ghost"
          onClick={() => {
            setError("");
            void change("status");
          }}
        >
          Refresh status
        </Button>
      </div>
      <h3>
        {warm?.phase === 2 ? "Phase 2 · Product replies" : "Phase 1 · Warmup"}
      </h3>
      {warm?.phase === 2 ? (
        <p>
          Answer the question first. Only mention your product when relevant and
          disclose your affiliation. Every reply still requires approval.
        </p>
      ) : (
        <p>
          Give specific help on posts published within 72 hours. No product
          mentions or links. Review every comment. Only verified comments or
          distinct UTC days with a verified comment count.
        </p>
      )}
      {warm && (
        <>
          <p>
            {warm.progress} of {warm.target} {warm.unit}
          </p>
          <progress
            className="w-full"
            aria-label="Warmup progress"
            value={Math.min(warm.progress, warm.target)}
            max={warm.target}
          />
          {warm.phase === 1 && (
            <>
              <form
                key={warm.target + warm.unit}
                className="flex flex-wrap gap-2 items-center"
                onSubmit={(e) => {
                  e.preventDefault();
                  void change("target", new FormData(e.currentTarget));
                }}
              >
                <label>
                  Target{" "}
                  <input
                    className="w-20"
                    required
                    type="number"
                    name="target"
                    min={1}
                    max={365}
                    defaultValue={warm.target}
                  />
                </label>
                <select
                  aria-label="Target unit"
                  name="unit"
                  defaultValue={warm.unit}
                >
                  <option value="comments">Comments</option>
                  <option value="days">Active days</option>
                </select>
                <Button variant="outline" disabled={busy}>
                  Save target
                </Button>
              </form>
              <Button
                disabled={busy || warm.progress < warm.target}
                onClick={() => {
                  if (
                    window.confirm(
                      "Switch to product replies for future drafts? Each still needs approval.",
                    )
                  )
                    void change("advance");
                }}
              >
                Switch to Phase 2
              </Button>
            </>
          )}
        </>
      )}
      {!warm && <p>Connect and refresh status to set your warmup target.</p>}
    </>
  );
}
type EngagementRow = {
  id: string;
  platform: string;
  title: string;
  url: string;
  date: string;
  published: string | null;
  comment: string | null;
  clicks: number | null;
  updated: string | null;
  metrics: Reply["engagement"];
};
function Engagement() {
  const [rows, setRows] = useState<EngagementRow[]>();
  const [error, setError] = useState(false);
  const [platform, setPlatform] = useState("All");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let current = true;
    async function load() {
      const result = await browserClient()?.rpc("engagement_rows", {});
      if (!current) return;
      setError(!Array.isArray(result?.data));
      if (Array.isArray(result?.data)) setRows(result.data);
    }
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 60000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [refresh]);
  if (error)
    return (
      <p role="alert">
        Could not load engagement.{" "}
        <Button onClick={() => setRefresh((v) => v + 1)}>Retry</Button>
      </p>
    );
  if (!rows) return <p role="status">Loading engagement…</p>;
  const list = rows.filter(
    (r) => platform === "All" || platform === r.platform,
  );
  const total = (key: "likes" | "comments" | "views" | "clicks") => {
    const values = list.flatMap(
      (r) => (key === "clicks" ? r.clicks : r.metrics?.[key]) ?? [],
    );
    return values.length
      ? values.reduce((a, b) => a + b, 0).toLocaleString()
      : "—";
  };
  const summary = [
    list.length,
    total("likes"),
    total("comments"),
    total("clicks"),
    total("views"),
  ];
  return (
    <>
      <div className="filters">
        <div role="group" aria-label="Engagement by platform">
          {["All", ...platforms].map((name, i) => (
            <Button
              key={name}
              variant="ghost"
              aria-pressed={platform === name}
              onClick={() => setPlatform(name)}
            >
              {i > 0 && <Badge i={i - 1} />}
              {name} ·{" "}
              {i ? rows.filter((r) => r.platform === name).length : rows.length}
            </Button>
          ))}
        </div>
      </div>
      <dl className="engagement-grid">
        {[
          "Total Posts",
          "Total Likes",
          "Total Comments",
          "Total Link Clicks",
          "Views",
        ].map((name, i) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{summary[i]}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2>Post performance</h2>
        <p>
          Posts count confirmed replies. Totals sum available source post
          counts. LinkedIn likes include reactions. Views are for your own posts
          only. A dash means unavailable.
        </p>
        {!list.length && <p>No confirmed replies yet.</p>}
        {list.map((row) => (
          <div className="record" key={row.id}>
            <div className="row">
              <Badge i={platforms.indexOf(row.platform)} />
              <strong>{row.platform}</strong>
              <small>
                {row.published ? "Published" : "Replied"}{" "}
                {new Date(row.published || row.date).toLocaleDateString()}
              </small>
            </div>
            <a
              className="block my-3 underline underline-offset-4"
              href={row.url}
              target="_blank"
              rel="noreferrer"
            >
              {row.title} ↗
            </a>
            <dl className="post-values">
              {["Likes", "Comments", "Link clicks", "Views"].map((label, i) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    {[
                      row.metrics?.likes,
                      row.metrics?.comments,
                      row.clicks,
                      row.metrics?.views,
                    ][i] ?? "—"}
                  </dd>
                </div>
              ))}
            </dl>
            <p>
              {row.comment ? (
                <a href={row.comment} target="_blank" rel="noreferrer">
                  Your reply ↗
                </a>
              ) : (
                "Your reply"
              )}{" "}
              · {row.metrics?.replyLikes ?? "—"} likes ·{" "}
              {row.metrics?.replyComments ?? "—"} replies
            </p>
            {row.updated && (
              <small>
                Last checked {new Date(row.updated).toLocaleString()}
              </small>
            )}
          </div>
        ))}
      </section>
    </>
  );
}

function Metrics({ item }: { item: Reply }) {
  const values = [
    item.engagement?.views,
    item.engagement?.likes,
    item.engagement?.comments,
    null,
    item.clicks,
  ];
  return (
    <dl className="metrics" aria-label="Post metrics">
      {metrics.map((name, i) => {
        const Icon = [Eye, Heart, MessageCircle, Share2, MousePointerClick][i];
        return (
          <div key={name}>
            <dt>
              <Icon />
              {name}
            </dt>
            <dd>{values[i] ?? "—"}</dd>
          </div>
        );
      })}
    </dl>
  );
}
function Card({
  item,
  refresh,
  canPost,
  showMetrics,
}: {
  item: Reply;
  refresh: () => void;
  canPost: boolean;
  showMetrics: boolean;
}) {
  const [edit, setEdit] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [copied, setCopied] = useState(false);
  const line =
    item.body.match(/[^.!?\n]+\?/) || item.body.match(/^[^.!?\n]+[.!]?/);
  async function review(
    action: "approve" | "reject" | "edit" | "queue" | "copy",
  ) {
    setBusy(true);
    setFeedback("");
    try {
      const client = browserClient();
      if (!client) throw new Error();
      const { error } =
        action === "queue"
          ? await client.rpc("queue_linkedin", {
              p_id: item.id,
              p_expected: item.reply,
            })
          : await client.rpc("review_draft", {
              p_id: item.id,
              p_action: action === "copy" ? "approve" : action,
              p_expected: item.reply,
              p_body: edit?.trim() ?? null,
            });
      if (error?.message === "Check freshness, product mentions and links") {
        setFeedback(
          "Warmup requires a dated post under 72 hours old and a helpful reply without product mentions or links.",
        );
        return;
      }
      if (error?.message === "Connect or resume the extension first") {
        setFeedback(
          "Connect Chrome in Settings or resume the extension. You can also approve and copy.",
        );
        return;
      }
      if (error) throw error;
      if (action === "copy") {
        try {
          await navigator.clipboard.writeText(item.reply);
          setCopied(true);
        } catch {
          setFeedback("Approved. Use Copy reply to copy the text.");
        }
      }
      setEdit(undefined);
      refresh();
    } catch {
      setFeedback(
        action === "queue"
          ? "Could not confirm the job. Refresh and check Settings before sharing manually."
          : "Could not save. Check your connection or refresh to review the latest draft.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function post() {
    if (!window.confirm("Publish this approved reply on Reddit now?")) return;
    setBusy(true);
    setFeedback("");
    const result = await request("/api/reddit", {
      id: item.id,
      body: item.reply,
    });
    setFeedback(result.message);
    refresh();
    setBusy(false);
  }
  return (
    <motion.article
      layout="position"
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
    >
      <div className="source row">
        <Badge i={platforms.indexOf(item.platform)} />
        <strong>{item.platform}</strong>
        <a href={item.source_url} target="_blank" rel="noopener noreferrer">
          View post ↗
        </a>
        <span className="score">
          <ChartColumn />
          Intent · {item.intent_score}/100
        </span>
      </div>
      <div className="content">
        {item.platform === "LinkedIn" && (
          <small>
            {item.published_at
              ? "Published " + new Date(item.published_at).toLocaleString()
              : "Publication date unavailable · ineligible for warmup"}
          </small>
        )}
        <p className="question">
          {line ? (
            <>
              {item.body.slice(0, line.index)}
              <mark>{line[0]}</mark>
              {item.body.slice((line.index ?? 0) + line[0].length)}
            </>
          ) : (
            item.body
          )}
        </p>
        <p className="rule">
          <ShieldCheck />
          <span>
            <b>Community rules</b> ·{" "}
            {item.platform === "LinkedIn"
              ? "Check the original post and disclose your affiliation. Approve & post sends this reply automatically through your connected Chrome extension."
              : item.rule_note}
          </span>
        </p>
        <div className="draft">
          <small>
            <Sparkles />
            Drafted reply
          </small>
          {edit !== undefined ? (
            <>
              <textarea
                autoFocus
                maxLength={1500}
                rows={5}
                aria-label="Edit draft"
                disabled={busy}
                value={edit}
                onChange={(e) => setEdit(e.target.value)}
              />
              <Button
                disabled={busy}
                variant="ghost"
                onClick={async () => {
                  setBusy(true);
                  try {
                    const result = await browserClient()?.rpc("product_link", {
                      p_id: item.id,
                    });
                    if (!result?.data) throw new Error();
                    const link =
                      "https://phonorix-ai.vercel.app/r/" + result.data.id;
                    setFeedback("Tracked destination · " + result.data.url);
                    setEdit((old) =>
                      old === undefined || old.includes(link)
                        ? old
                        : (old.trim() + " " + link).trim(),
                    );
                  } catch {
                    setFeedback(
                      "Save a public product URL first. LinkedIn warmup replies cannot include links.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Insert tracked product link
              </Button>
            </>
          ) : (
            <p>{item.reply}</p>
          )}
        </div>
        <div className="actions row">
          {item.status === "approved" ? (
            <>
              <motion.strong
                role="status"
                className="stamp"
                initial={{ scale: 1.25 }}
                animate={{ scale: 1, rotate: -4 }}
              >
                <Check />
                {item.posted ? "Posted" : "Approved"}
              </motion.strong>
              {item.comment_url && (
                <a href={item.comment_url} target="_blank" rel="noreferrer">
                  View comment
                </a>
              )}
              {item.linkedin_state === "failed" && (
                <span>
                  {item.delivery_note}. Check LinkedIn before sharing.
                </span>
              )}
              {item.linkedin_state === "queued" ? (
                <span>Queued for Chrome</span>
              ) : item.linkedin_state === "sending" ? (
                <span>
                  Awaiting confirmation. Check LinkedIn before sharing.
                </span>
              ) : item.posting && !item.posted ? (
                <span>Awaiting confirmation. Check Reddit before sharing.</span>
              ) : (
                !item.posted && (
                  <>
                    <span>
                      {canPost && item.platform === "Reddit"
                        ? "Ready to post"
                        : "Share manually on " + item.platform}
                    </span>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(item.reply);
                          setCopied(true);
                          setFeedback("");
                        } catch {
                          setFeedback(
                            "Select the reply text and copy it manually.",
                          );
                        }
                      }}
                    >
                      <Copy />
                      {copied ? "Copied" : "Copy reply"}
                    </Button>
                    {canPost && item.platform === "Reddit" && (
                      <Button disabled={busy} onClick={post}>
                        {busy ? "Posting…" : "Post to Reddit"}
                      </Button>
                    )}
                  </>
                )
              )}
            </>
          ) : item.status === "rejected" ? (
            <strong role="status">Rejected</strong>
          ) : edit !== undefined ? (
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setEdit(undefined)}
              >
                Cancel
              </Button>
              <Button
                disabled={
                  busy ||
                  !edit.trim() ||
                  edit.length > 1500 ||
                  edit.trim() === item.reply
                }
                onClick={() => review("edit")}
              >
                Save draft
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => review("reject")}
              >
                <X />
                Reject
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setEdit(item.reply)}
              >
                <Pencil />
                Edit
              </Button>
              {item.platform === "LinkedIn" && (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => review("copy")}
                >
                  Approve &amp; copy
                </Button>
              )}
              <Button
                disabled={busy}
                onClick={() =>
                  review(item.platform === "LinkedIn" ? "queue" : "approve")
                }
              >
                <Check />
                {item.platform === "LinkedIn" ? "Approve & post" : "Approve"}
              </Button>
            </>
          )}
        </div>
        {feedback && (
          <p className="mt-3" role="status">
            {feedback}
          </p>
        )}
      </div>
      {showMetrics && item.status !== "rejected" && <Metrics item={item} />}
    </motion.article>
  );
}
function Activity({
  items,
  totals,
  platform,
  set,
}: {
  items: Reply[];
  totals: Totals[];
  platform: string;
  set: (value: string) => void;
}) {
  return (
    <>
      <section>
        <h2>Review totals</h2>
        <p>
          Posted counts confirmed Reddit submissions and LinkedIn comments
          verified by Chrome. These are also included in Approved.
        </p>
        <div className="totals">
          {["All", ...platforms].map((name, i) => {
            const rows = totals.filter((x) => !i || x.platform === name);
            return (
              <button
                key={name}
                aria-pressed={platform === name}
                onClick={() => set(name)}
              >
                <span>
                  {i > 0 && <Badge i={i - 1} />}
                  {i ? name : "All platforms"}
                </span>
                {counts.map((key) => (
                  <span key={key}>
                    {states[key]}
                    <b>{sum(rows, key)}</b>
                  </span>
                ))}
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <h2>Post performance</h2>
        <p>
          Open Engagement for post and reply metrics. Manual shares are not
          tracked.
        </p>
        {!items.length && <p>No replies yet.</p>}
        {items.map((x) => (
          <div className="record" key={x.id}>
            <div className="row">
              <Badge i={platforms.indexOf(x.platform)} />
              <strong>{x.platform}</strong>
              <small>Reply · {x.posted ? "Posted" : states[x.status]}</small>
            </div>
            <p>{x.body}</p>
            <Metrics item={x} />
          </div>
        ))}
      </section>
    </>
  );
}
type WorkspaceProps = {
  userId: string;
  email?: string;
  initial?: string[];
  selected?: string[];
  loadFailed: boolean;
  notices: string[];
  lastScan?: string;
  canPost: boolean;
  owner?: boolean;
};
function Workspace({
  userId,
  email,
  initial,
  selected,
  loadFailed,
  notices,
  lastScan,
  canPost,
  owner,
}: WorkspaceProps) {
  const tabs = owner ? [...baseTabs, "Waitlist"] : baseTabs;
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  async function logout() {
    setLoggingOut(true);
    try {
      const client = browserClient();
      if (!client || (await client.auth.signOut({ scope: "local" })).error)
        throw new Error();
      window.location.replace("/login");
    } catch {
      setProblem("Could not log out. Please retry.");
      setLoggingOut(false);
    }
  }
  const [tab, select] = useState(0),
    [menu, toggle] = useState(false),
    [profile, generate] = useState(initial),
    [filter, filterBy] = useState("All"),
    [status, setStatus] = useState(""),
    [offset, setOffset] = useState(0),
    [inbox, setInbox] = useState<{ items: Reply[]; totals: Totals[] }>(),
    [error, warn] = useState(""),
    [version, reload] = useState(0),
    [message, setMessage] = useState(lastScan ?? ""),
    [busy, setBusy] = useState(false),
    [showMetrics, show] = useState(true),
    [saved, save] = useState(false),
    [dirty, setDirty] = useState(false),
    [active, setActive] = useState(selected ?? []),
    [enabled, setEnabled] = useState(selected ?? platforms);
  const refresh = () => reload((v) => v + 1);
  const visible = inbox?.items ?? [];
  const rows =
    inbox?.totals.filter(
      (row) => filter === "All" || row.platform === filter,
    ) ?? [];
  const count = status
    ? sum(rows, status as Status)
    : sum(rows, "pending") + sum(rows, "approved") + sum(rows, "rejected");
  useEffect(() => {
    let current = true;
    async function load() {
      warn("");
      const result = await browserClient()?.rpc("review_inbox", {
        p_platform: filter === "All" ? null : filter,
        p_status: status || null,
        p_offset: offset,
      });
      if (!current) return;
      if (!result?.data || result.error) {
        setInbox(undefined);
        warn(
          result?.error?.code === "PGRST202"
            ? "Ask your administrator to apply the Intent Engine database migration."
            : "Could not load replies. Check your connection and session.",
        );
      } else if (!result.data.items.length && offset) {
        setOffset(offset - 20);
      } else {
        setInbox(result.data);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [filter, status, offset, version]);
  useEffect(() => {
    if (tab > 1) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) reload((v) => v + 1);
    }, 60000);
    return () => window.clearInterval(timer);
  }, [tab]);
  function changeFilter(platform: string, value: string, page = 0) {
    setInbox(undefined);
    filterBy(platform);
    setStatus(value);
    setOffset(page);
    refresh();
  }
  function go(i: number) {
    if (tab === 2 && i !== 2) {
      setEnabled(profile ? active : platforms);
      save(false);
      setDirty(false);
    }
    select(i);
    toggle(false);
    setProblem("");
    changeFilter("All", "");
    window.scrollTo(0, 0);
  }
  async function start() {
    setBusy(true);
    setMessage("Searching public posts, scoring intent and drafting replies…");
    const result = await request("/api/scan");
    setMessage(result.message);
    if (result.ok) go(0);
    else refresh();
    setBusy(false);
  }
  const scanButton = (
    <Button
      disabled={busy || saving || !active.length || loadFailed}
      onClick={start}
    >
      {busy ? "Scanning…" : "Find customers now"}
    </Button>
  );
  return (
    <div className="dashboard">
      <aside>
        <div className="brandline">
          <Logo />
          <Button
            className="menu"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            variant="outline"
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </Button>
        </div>
        <nav aria-label="Dashboard" className={menu ? "open" : ""}>
          <small>Workspace</small>
          {tabs.map((name, i) => {
            const Icon = [Inbox, ChartColumn, Package, Settings, TrendingUp, Users][i];
            return (
              <Button
                key={name}
                aria-label={name}
                aria-current={tab === i ? "page" : undefined}
                variant="ghost"
                onClick={() => go(i)}
              >
                <Icon />
                {name}
                {i === 0 && inbox && (
                  <span>{sum(inbox.totals, "pending")}</span>
                )}
              </Button>
            );
          })}
        </nav>
        <div className="bottom">
          <button onClick={() => go(2)}>
            <Package />
            <span>
              <small>Product</small>
              {profile?.[0] || "Set up product"}
            </span>
          </button>
          <a href="/">
            <ArrowLeft />
            Back to home
          </a>
        </div>
      </aside>
      <main>
        <div className="top">
          <div className="row">
            <span className={busy ? "radar" : "radar paused"}>
              <Radio />
              {busy
                ? "Scanning"
                : !profile
                  ? "Set up product"
                  : active.length
                    ? "Idle"
                    : "Paused"}
            </span>
            <div className="row networks">
              {platforms.map(
                (name, i) =>
                  active.includes(name) && <Badge key={name} i={i} />,
              )}
            </div>
          </div>
        </div>
        <div className="workspace">
          <h1>{tabs[tab]}</h1>
          <p className="intro">
            {
              [
                "Read the highlighted line, check the draft, and decide. Nothing posts without you. Indie Hackers, Product Hunt and X are coming soon.",
                "Track your reviews and see what each platform reports.",
                "Describe your product once to shape your reply drafts.",
                "Control your workspace and review the publishing rules.",
                "See how conversations are developing after your replies were posted.",
                "Pre-registrations, who joined, and which marketing source brought them.",
              ][tab]
            }
          </p>
          {tab === 0 && <ExtensionSettings banner={() => go(3)} />}
          {tab === 4 && <Engagement />}
          {tab === 5 && owner && <WaitlistAdmin />}
          {(tab === 0 || tab === 2) && notices.length > 0 && (
            <ul className="notices">
              {notices.map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
          )}
          {message && (busy || tab === 0 || tab === 2) && (
            <p className="mb-4" role="status">
              {message}
            </p>
          )}
          {tab < 2 && error && (
            <p role="alert">
              {error}{" "}
              <Button variant="outline" onClick={refresh}>
                Retry
              </Button>
            </p>
          )}
          {tab < 2 && !error && !inbox && <p role="status">Loading replies…</p>}
          {tab === 0 && (
            <>
              <div className="filters">
                <div role="group" aria-label="Platform">
                  {["All", ...platforms].map((name, i) => (
                    <Button
                      key={name}
                      aria-label={name}
                      aria-pressed={filter === name}
                      variant={filter === name ? "default" : "ghost"}
                      onClick={() => changeFilter(name, status)}
                    >
                      {i > 0 && <Badge i={i - 1} />}
                      {name}
                    </Button>
                  ))}
                </div>
                <label className="select">
                  <ListFilter />
                  <select
                    aria-label="Status"
                    value={status}
                    onChange={(e) => changeFilter(filter, e.target.value)}
                  >
                    <option value="">All statuses</option>
                    {counts.map((key) => (
                      <option key={key} value={key}>
                        {states[key]}
                      </option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
                {active.length ? (
                  scanButton
                ) : (
                  <Button onClick={() => go(2)}>
                    {profile ? "Choose platforms" : "Set up product"}
                  </Button>
                )}
              </div>
              <div className="summary">
                <small aria-live="polite">
                  {inbox && (
                    <>
                      {count} {count === 1 ? "conversation" : "conversations"}
                    </>
                  )}
                </small>
                <span>
                  <LockKeyhole />
                  Nothing posts without your approval
                </span>
              </div>
              {inbox && !visible.length && (
                <section role="status">
                  {status || filter !== "All" ? (
                    <>
                      <h2>No matching drafts</h2>
                      <Button variant="outline" onClick={() => go(tab)}>
                        Clear filters
                      </Button>
                    </>
                  ) : (
                    <>
                      <h2>No replies yet</h2>
                      <p>
                        {!profile
                          ? "Save your product to start finding conversations."
                          : !active.length
                            ? "Choose a platform in Product to start scanning."
                            : "New drafts will appear here when a scan finds relevant requests for help."}
                      </p>
                    </>
                  )}
                </section>
              )}
              {visible.map((item) => (
                <Card
                  key={item.id}
                  item={item}
                  canPost={canPost}
                  showMetrics={showMetrics}
                  refresh={refresh}
                />
              ))}
              <details>
                <summary>How is intent scored?</summary>
                <p>
                  AI scores how closely a post matches your product and how
                  clearly it asks for help. Only scores of 50 or higher out of
                  100 qualify for a reply. Review each original post before
                  approving.
                </p>
              </details>
            </>
          )}
          {tab === 1 && inbox && (
            <Activity
              items={visible}
              totals={inbox.totals}
              platform={filter}
              set={(name) => changeFilter(name, "")}
            />
          )}
          {tab < 2 && inbox && (offset > 0 || count > 20) && (
            <div className="actions row">
              <Button
                variant="outline"
                disabled={!offset}
                onClick={() => changeFilter(filter, status, offset - 20)}
              >
                Previous
              </Button>
              <small>
                {offset + 1}–{offset + visible.length} of {count}
              </small>
              <Button
                variant="outline"
                disabled={offset + 20 >= count}
                onClick={() => changeFilter(filter, status, offset + 20)}
              >
                Next
              </Button>
            </div>
          )}
          {tab === 2 && (
            <>
              <section>
                <h2>Product details</h2>
                <p>
                  Manual and scheduled scans can send product details and public
                  posts to AI and search providers. To pause, uncheck all
                  platforms and save.
                </p>
                {loadFailed && (
                  <p role="alert">
                    Could not load your saved product. Reload before saving.
                  </p>
                )}
                {problem && <p role="alert">{problem}</p>}
                <form
                  className="product"
                  onChange={() => setDirty(true)}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (saving || busy || loadFailed) return;
                    const values = Array.from(
                      new FormData(e.currentTarget).values(),
                      (x) => String(x).trim(),
                    );
                    const [
                      name,
                      description,
                      audience,
                      problem,
                      url,
                      competitors,
                      keywords,
                    ] = values;
                    setSaving(true);
                    setProblem("");
                    try {
                      const client = browserClient();
                      if (!client) throw new Error();
                      const { error } = await client.from("products").upsert(
                        {
                          user_id: userId,
                          name,
                          description,
                          audience,
                          problem,
                          url,
                          competitors,
                          keywords,
                          platforms: enabled,
                        },
                        { onConflict: "user_id" },
                      );
                      if (error) throw error;
                    } catch {
                      setProblem(
                        "Could not save your product. Check your connection and session, then retry.",
                      );
                      return;
                    } finally {
                      setSaving(false);
                    }
                    generate(values);
                    setActive(enabled);
                    setMessage("");
                    save(true);
                    setDirty(false);
                  }}
                >
                  {fields.map((x, i) => (
                    <label key={x}>
                      {x}
                      {i >= 4 && <span> · optional</span>}
                      <input
                        name={x}
                        disabled={saving || busy || loadFailed}
                        type={i === 4 ? "url" : "text"}
                        required={i < 4}
                        pattern={i === 4 ? "https?://.+" : ".*\\S.*"}
                        maxLength={i === 0 ? 70 : 200}
                        defaultValue={profile?.[i] ?? ""}
                        placeholder={
                          i === 4
                            ? "https://…"
                            : i >= 5
                              ? "Separate with commas"
                              : ""
                        }
                      />
                    </label>
                  ))}
                  <Button disabled={saving || busy || loadFailed}>
                    {saving ? "Saving…" : "Save product"}
                  </Button>
                </form>
                {profile && !dirty && (
                  <div className="actions row">
                    {saved && <span role="status">Saved to your account</span>}
                    {active.length ? scanButton : <span>Scanning paused</span>}
                  </div>
                )}
              </section>
              <section>
                <h2>Platforms</h2>
                {platforms.map((platform) => (
                  <label className="setting" key={platform}>
                    {platform}
                    {platform === "LinkedIn" ? " · Chrome or manual" : ""}
                    <input
                      type="checkbox"
                      role="switch"
                      disabled={saving || busy || loadFailed}
                      checked={enabled.includes(platform)}
                      onChange={(event) => {
                        setDirty(true);
                        setEnabled(
                          event.target.checked
                            ? [...enabled, platform]
                            : enabled.filter((value) => value !== platform),
                        );
                      }}
                    />
                  </label>
                ))}
                {["Indie Hackers", "Product Hunt", "X"].map((platform) => (
                  <label className="setting" key={platform}>
                    {platform} · Coming soon
                    <input type="checkbox" disabled />
                  </label>
                ))}
              </section>
              {profile && (
                <section>
                  <small>Saved product</small>
                  <h2>Marketing profile</h2>
                  <h3>{profile[0]}</h3>
                  <p>{profile[1]}</p>
                  <h3>Audience and buying signals</h3>
                  <p>
                    Look for {profile[2]} asking about {profile[3]}. Match
                    requests mentioning {profile[6] || profile[1]}
                    {profile[5] && " or alternatives to " + profile[5]}.
                  </p>
                  <h3>Reply guidance</h3>
                  <p>
                    Lead with practical advice, disclose your affiliation and
                    respect community rules.{" "}
                    {profile[4] &&
                      "Only share " + profile[4] + " when invited and allowed."}
                  </p>
                  <Button variant="outline" onClick={() => go(0)}>
                    Review replies <ArrowRight />
                  </Button>
                </section>
              )}
            </>
          )}
          {tab === 3 && (
            <>
              <section>
                <ExtensionSettings />
              </section>
              <section>
                <h2>Profile</h2>
                <Button
                  variant="outline"
                  disabled={loggingOut}
                  onClick={logout}
                >
                  Log out
                </Button>
                {problem && <p role="alert">{problem}</p>}
                <p>{email}</p>
                <label className="setting">
                  Email notifications <input type="checkbox" disabled />
                </label>
                <p>Notifications are coming soon.</p>
              </section>

              <section>
                <h2>Danger zone</h2>
                <p>
                  Account deletion becomes available when account management is
                  connected.
                </p>
                <Button variant="outline" disabled>
                  Delete account
                </Button>
              </section>
              <section>
                <h2>Approval and safety</h2>
                <div className="setting">
                  <div>
                    <strong>Nothing posts without your approval</strong>
                    <p>
                      Approve &amp; post authorizes automatic LinkedIn posting.
                      Approve &amp; copy keeps sharing manual.
                    </p>
                  </div>
                  <strong className="locked">
                    <LockKeyhole />
                    Locked ON
                  </strong>
                </div>
                {platforms.map((name, i) => (
                  <div className="setting" key={name}>
                    <div className="row">
                      <Badge i={i} />
                      <strong>{name}</strong>
                    </div>
                    <span>
                      {i === 1
                        ? "Chrome extension or manual"
                        : canPost
                          ? "Post after approval"
                          : "Copy and share manually"}
                    </span>
                  </div>
                ))}
                <div className="setting">
                  <strong>Indie Hackers, Product Hunt and X</strong>
                  <span>Coming soon</span>
                </div>
              </section>
              <section>
                <h2>Workspace preferences</h2>
                <label className="setting">
                  <span>
                    <strong>Show post metrics</strong>Display the engagement row
                    on review cards.
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={showMetrics}
                    onChange={() => show(!showMetrics)}
                  />
                </label>
                <p>This display preference resets when you reload.</p>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
export default function Site(props: WorkspaceProps) {
  return (
    <MotionConfig reducedMotion="user">
      <Workspace {...props} />
    </MotionConfig>
  );
}
