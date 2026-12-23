"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- Full navigation resets the standalone Muse pages and their animation loops. */
import "../app/style.css";
import { browserClient } from "../lib/auth/browser";
import Image from "next/image";
import { useState } from "react";
import { motion, MotionConfig } from "motion/react";
import {
  ArrowRight,
  ArrowLeft,
  ListFilter,
  RotateCcw,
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
  Package,
  Settings,
} from "lucide-react";
import { Button } from "./ui/button";
import { examples, scan, platforms } from "../lib/scanner";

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
type Item = ReturnType<typeof scan>[number] & {
  status?: "Approved" | "Rejected";
  edit?: string;
};
const tabs = ["Approval Replies", "Activity", "Product", "Settings"];
const fields = [
  "Name",
  "One-line description",
  "Who it is for",
  "Problem",
  "URL",
  "Competitors",
  "Keywords",
];
const sample = [
  examples[0],
  "Simple invoices and payment reminders",
  "Solo freelancers",
  "Chasing overdue payments",
  "",
  "",
  "invoicing, payment reminders",
];
const metrics = ["Views", "Likes", "Comments", "Shares", "Link clicks"];
const states = [
  "All statuses",
  "Needs approval",
  "Approved",
  "Rejected",
  "Posted",
];
function Metrics() {
  return (
    <dl className="metrics" aria-label="Post metrics unavailable">
      {metrics.map((name, i) => {
        const Icon = [Eye, Heart, MessageCircle, Share2, MousePointerClick][i];
        return (
          <div key={name}>
            <dt>
              <Icon />
              {name}
            </dt>
            <dd>—</dd>
          </div>
        );
      })}
    </dl>
  );
}
function Card({
  item,
  update,
  busy,
  showMetrics,
}: {
  item: Item;
  update: (x: Item) => void;
  busy: boolean;
  showMetrics: boolean;
}) {
  const i = platforms.indexOf(item.platform);
  const score = [
    /\?/.test(item.question),
    /any|what|how|can|recommend|has anyone/i.test(item.question),
    /tool|app|tracker|editor|solution|payment|habit|clip/i.test(item.question),
  ].filter(Boolean).length;
  const undo = (
    <Button
      variant="ghost"
      onClick={() => update({ ...item, status: undefined })}
    >
      <RotateCcw />
      Undo
    </Button>
  );
  return (
    <motion.article
      layout="position"
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
    >
      <div className="source row">
        <Badge i={i} />
        <strong>{item.platform}</strong>
        <span>{item.source}</span>
        {item.status === "Rejected" ? (
          <>
            <b role="status">Rejected</b>
            {undo}
          </>
        ) : (
          <span
            className="score"
            title="One point each for a question, a request phrase and a specific need"
          >
            <ChartColumn />
            {score === 3 ? "High intent" : "Intent score"} · {score}/3
          </span>
        )}
      </div>
      {item.status !== "Rejected" && (
        <div className="content">
          <p className="question">
            <mark>{item.question}</mark> {item.context}
          </p>
          <p className="rule">
            <ShieldCheck />
            <span>
              <b>Community rule</b> · {item.rule}
            </span>
          </p>
          <div className="draft">
            <small>
              <Sparkles />
              Drafted reply · in your voice
            </small>
            {item.edit !== undefined ? (
              <textarea
                autoFocus
                maxLength={1500}
                rows={5}
                aria-label="Edit draft"
                value={item.edit}
                onChange={(e) => update({ ...item, edit: e.target.value })}
              />
            ) : (
              <p>{item.reply || "Drafting…"}</p>
            )}
          </div>
          <div className="actions row">
            {item.status === "Approved" ? (
              <>
                <motion.strong
                  role="status"
                  className="stamp"
                  initial={{ scale: 1.25 }}
                  animate={{ scale: 1, rotate: -4 }}
                >
                  <Check />
                  Approved
                </motion.strong>
                <span>Demo only · Nothing posted</span>
                {undo}
              </>
            ) : item.edit !== undefined ? (
              <>
                <Button
                  variant="ghost"
                  onClick={() => update({ ...item, edit: undefined })}
                >
                  Cancel
                </Button>
                <Button
                  disabled={!item.edit.trim()}
                  onClick={() =>
                    update({
                      ...item,
                      reply: item.edit!.trim(),
                      edit: undefined,
                    })
                  }
                >
                  Save draft
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => update({ ...item, status: "Rejected" })}
                >
                  <X />
                  Reject
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => update({ ...item, edit: item.reply })}
                >
                  <Pencil />
                  Edit
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => update({ ...item, status: "Approved" })}
                >
                  <Check />
                  Approve
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {showMetrics && item.status !== "Rejected" && <Metrics />}
    </motion.article>
  );
}
function Activity({ items }: { items: Item[] }) {
  const [platform, set] = useState("All");
  const visible = items.filter(
    (x) => platform === "All" || x.platform === platform,
  );
  return (
    <>
      <section>
        <h2>Review totals</h2>
        <p>Based on decisions in this demo session.</p>
        <div className="totals">
          {["All", ...platforms].map((name, i) => {
            const rows = items.filter((x) => !i || x.platform === name);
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
                {["Needs approval", "Approved", "Rejected", "Posted"].map(
                  (s) => (
                    <span key={s}>
                      {s}
                      <b>
                        {
                          rows.filter(
                            (x) => (x.status || "Needs approval") === s,
                          ).length
                        }
                      </b>
                    </span>
                  ),
                )}
              </button>
            );
          })}
        </div>
      </section>
      <section>
        <h2>Post performance</h2>
        <p>
          No live posts or connected accounts. A dash means the platform has
          supplied no data.
        </p>
        {visible.map((x) => (
          <div className="record" key={x.platform}>
            <div className="row">
              <Badge i={platforms.indexOf(x.platform)} />
              <strong>{x.platform}</strong>
              <small>Reply · {x.status || "Needs approval"}</small>
            </div>
            <p>{x.question}</p>
            <Metrics />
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
};
function Workspace({
  userId,
  email,
  initial,
  selected,
  loadFailed,
}: WorkspaceProps) {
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
    [profile, generate] = useState(initial ?? sample),
    [items, setItems] = useState<Item[]>(() => scan(initial?.[1] ?? sample[0])),
    [filter, filterBy] = useState("All"),
    [status, setStatus] = useState(states[0]),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false),
    [paused, pause] = useState(false),
    [showMetrics, show] = useState(true),
    [saved, save] = useState(false);
  const [enabled, setEnabled] = useState<string[]>(selected ?? [...platforms]);
  async function start(p: string) {
    warn("");
    const results = scan(p);
    setItems(results.map((x) => ({ ...x, reply: "" })));
    setBusy(true);
    try {
      const { simulateReadableStream } = await import("ai");
      await Promise.all(
        results.map(async (item, i) => {
          const reader = simulateReadableStream({
            chunks: item.reply.split(/(?<= )/),
            chunkDelayInMs: 32,
          }).getReader();
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            setItems((old) =>
              old.map((x, j) =>
                i === j ? { ...x, reply: x.reply + chunk.value } : x,
              ),
            );
          }
        }),
      );
    } catch {
      setItems(results);
      warn("Streaming unavailable. Showing complete demo drafts.");
    }
    setBusy(false);
  }
  const visible = items.filter(
    (x) =>
      enabled.includes(x.platform) &&
      (filter === "All" || x.platform === filter) &&
      (status === states[0] || status === (x.status || "Needs approval")),
  );
  const pending = items.filter(
    (x) => enabled.includes(x.platform) && !x.status,
  ).length;
  function go(i: number) {
    select(i);
    toggle(false);
    filterBy("All");
    setStatus(states[0]);
    window.scrollTo(0, 0);
  }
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
            const Icon = [Inbox, ChartColumn, Package, Settings][i];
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
                {i === 0 && <span>{pending}</span>}
              </Button>
            );
          })}
        </nav>
        <div className="bottom">
          <button onClick={() => go(2)}>
            <Package />
            <span>
              <small>Product</small>
              {profile[0]}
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
            <span className={paused ? "radar paused" : "radar"}>
              <Radio />
              {paused || !enabled.length ? "Paused" : "Demo scanning"}
            </span>
            <div className="row networks">
              {platforms.map(
                (name, i) =>
                  enabled.includes(name) && <Badge key={name} i={i} />,
              )}
            </div>
          </div>
          <small className="tag">Demo data</small>
        </div>
        <div className="workspace">
          <h1>{tabs[tab]}</h1>
          <p className="intro">
            {
              [
                "Read the highlighted line, check the draft, and decide. Nothing posts without you. Indie Hackers, Product Hunt and X are coming soon.",
                "Track your reviews and see what each platform reports.",
                "Describe your product once to shape your reply drafts.",
                "Control your demo workspace and review the publishing rules.",
              ][tab]
            }
          </p>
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
                      onClick={() => filterBy(name)}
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
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {states.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              </div>
              <div className="summary">
                <small aria-live="polite">
                  {visible.length}{" "}
                  {visible.length === 1 ? "conversation" : "conversations"}
                </small>
                <span>
                  <LockKeyhole />
                  Nothing posts without your approval
                </span>
              </div>
              {error && <p role="alert">{error}</p>}
              {!visible.length && (
                <section role="status">
                  <h2>
                    {status === "Posted"
                      ? "Nothing published"
                      : "No matching drafts"}
                  </h2>
                  <p>
                    {status === "Posted"
                      ? "Approvals stay in this demo. No replies are sent."
                      : "Try a different platform or review status."}
                  </p>
                  <Button variant="outline" onClick={() => go(tab)}>
                    Clear filters
                  </Button>
                </section>
              )}
              {visible.map((item) => (
                <Card
                  key={item.platform}
                  item={item}
                  busy={busy}
                  showMetrics={showMetrics}
                  update={(x) =>
                    setItems((current) =>
                      current.map((y) => (y.platform === x.platform ? x : y)),
                    )
                  }
                />
              ))}
              <details>
                <summary>How is intent scored?</summary>
                <p>
                  Each demo post earns one point for a question mark, one for a
                  request phrase and one for naming a specific tool or need. All
                  three signals indicate high intent. This is a text check, not
                  a probability of purchase.
                </p>
              </details>
            </>
          )}
          {tab === 1 && (
            <Activity
              items={items.filter((item) => enabled.includes(item.platform))}
            />
          )}
          {tab === 2 && (
            <>
              <section>
                <h2>Product details</h2>
                <p>
                  Save product details and platform choices to your account.
                  Replies remain examples.
                </p>
                {loadFailed && (
                  <p role="alert">
                    Could not load your saved product. Reload before saving.
                  </p>
                )}
                {problem && <p role="alert">{problem}</p>}
                <form
                  className="product"
                  onChange={() => save(false)}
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
                    if (values.some((v, i) => v !== profile[i])) {
                      generate(values);
                      void start(values[1]);
                    }
                    save(true);
                  }}
                >
                  {fields.map((x, i) => (
                    <label key={x}>
                      {x}
                      {i >= 4 && <span> · optional</span>}
                      <input
                        name={x}
                        disabled={saving || loadFailed}
                        type={i === 4 ? "url" : "text"}
                        required={i < 4}
                        pattern={i === 4 ? "https?://.+" : ".*\\S.*"}
                        maxLength={i === 0 ? 70 : 200}
                        defaultValue={profile === sample ? "" : profile[i]}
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
                  <p>
                    Changing details replaces the current demo drafts and review
                    decisions.
                  </p>
                  <Button disabled={saving || busy || loadFailed}>
                    {saving
                      ? "Saving…"
                      : busy
                        ? "Preparing demo replies…"
                        : "Save product"}
                  </Button>
                </form>
              </section>
              <section>
                <h2>Platforms</h2>
                {platforms.map((platform) => (
                  <label className="setting" key={platform}>
                    {platform}
                    {platform === "LinkedIn" ? " · Assisted" : ""}
                    <input
                      type="checkbox"
                      role="switch"
                      disabled={saving || loadFailed}
                      checked={enabled.includes(platform)}
                      onChange={(event) => {
                        save(false);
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
              <section role="status">
                <small>
                  {saved
                    ? "Saved to your account"
                    : profile === sample
                      ? "Example profile"
                      : "Current profile"}
                </small>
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
            </>
          )}
          {tab === 3 && (
            <>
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
                      Every draft requires a decision. Even approved drafts stay
                      here in demo mode.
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
                        ? "Assisted mode · Share manually"
                        : "Demo only · No live connection"}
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
                    <strong>Demo scanning</strong>Animate the scanning
                    indicator. No live searches or DMs.
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={!paused}
                    onChange={() => pause(!paused)}
                  />
                </label>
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
                <p>
                  Demo preferences and review decisions reset when you reload.
                </p>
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
