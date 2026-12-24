"use client";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Image from "next/image";
import { browserClient } from "../lib/auth/browser";
import { storedUtm, trackEvent } from "../lib/analytics";

type Entry = {
  email: string;
  product_name?: string | null;
  product_url?: string | null;
  product_description?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  created_at?: string;
};

// Pre-registration page shown to normal users after sign up / sign in.
// The dashboard stays locked until the owner opens access.
export function WaitlistPage({
  userId,
  email,
}: {
  userId: string;
  email?: string;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  // Join the waitlist as soon as a signed-in user lands here, so the
  // registration is counted even if they never fill the optional form.
  useEffect(() => {
    let current = true;
    async function join() {
      const client = browserClient();
      if (!client || !email) return;
      const utm = storedUtm();
      const { data: existing, error } = await client
        .from("waitlist")
        .select("product_name,product_url,product_description")
        .eq("user_id", userId)
        .maybeSingle();
      if (!current) return;
      if (error) {
        // Waitlist table not migrated yet: keep the registration in the
        // user's own auth metadata so nothing is lost.
        await client.auth.updateUser({
          data: { waitlist: { email, ...utm, joined_at: new Date().toISOString() } },
        });
        return;
      }
      if (existing) {
        setSaved(!!existing.product_name);
        return;
      }
      const { error: insertError } = await client
        .from("waitlist")
        .insert({ user_id: userId, email, ...utm });
      if (!insertError) trackEvent("waitlist_joined");
    }
    void join();
    return () => {
      current = false;
    };
  }, [userId, email]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const product = {
      product_name: String(values.get("product_name") ?? "").trim().slice(0, 100),
      product_url: String(values.get("product_url") ?? "").trim().slice(0, 200),
      product_description: String(values.get("product_description") ?? "")
        .trim()
        .slice(0, 500),
    };
    setBusy(true);
    setMessage("");
    try {
      const client = browserClient();
      if (!client) throw new Error();
      const { error } = await client
        .from("waitlist")
        .update(product)
        .eq("user_id", userId);
      if (error) {
        const { error: metaError } = await client.auth.updateUser({
          data: { waitlist: { email, ...storedUtm(), ...product } },
        });
        if (metaError) throw new Error();
      }
      setSaved(true);
      setMessage("Saved. We will email you when your access opens.");
    } catch {
      setMessage("Could not save right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await browserClient()?.auth.signOut({ scope: "local" });
    window.location.replace("/login");
  }

  return (
    <main className="waitlist-page">
      <style>{waitlistCss}</style>
      <div className="waitlist-card" role="dialog" aria-labelledby="waitlist-title">
        <Image
          src="/phonorix-logo.png"
          width={113}
          height={46}
          alt="phonorix ai"
          unoptimized
        />
        <h1 id="waitlist-title">You&apos;re on the waitlist</h1>
        <p>
          Phonorix AI is opening access in small batches. Your spot is saved
          {email ? (
            <>
              {" "}
              for <strong>{email}</strong>
            </>
          ) : null}
          . We will email you as soon as your dashboard opens.
        </p>
        <form onSubmit={submit}>
          <label>
            Product name <span>(optional)</span>
            <input name="product_name" maxLength={100} placeholder="Your product" />
          </label>
          <label>
            Product link <span>(optional)</span>
            <input
              name="product_url"
              type="url"
              maxLength={200}
              placeholder="https://yourproduct.com"
            />
          </label>
          <label>
            What does it do? <span>(optional)</span>
            <textarea
              name="product_description"
              maxLength={500}
              rows={3}
              placeholder="One or two lines about your product and who it is for."
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Saving…" : saved ? "Update my details" : "Save my details"}
          </button>
          {message && <p role="status">{message}</p>}
        </form>
        <button className="waitlist-logout" onClick={logout}>
          Log out
        </button>
      </div>
    </main>
  );
}

// Owner-only view: traffic (visitors, clicks, signups), how many people
// pre-registered, who they are, and which marketing source brought them.
// All data is first-party, from our own Supabase tables.
type AnalyticsRow = {
  event_type: string;
  path?: string | null;
  utm_source?: string | null;
  referrer?: string | null;
  session_id: string;
  created_at?: string;
};

const eventLabels: Record<string, string> = {
  page_view: "Page view",
  get_started_click: "Get started click",
  signup: "Sign up",
  waitlist_joined: "Waitlist joined",
};

function sourceOf(row: { utm_source?: string | null; referrer?: string | null }) {
  if (row.utm_source) return row.utm_source;
  if (row.referrer) {
    try {
      return new URL(row.referrer).hostname.replace(/^www\./, "");
    } catch {
      return "referral";
    }
  }
  return "direct / unknown";
}

export function WaitlistAdmin() {
  const [rows, setRows] = useState<Entry[]>();
  const [events, setEvents] = useState<AnalyticsRow[]>();
  const [error, setError] = useState("");
  const [trafficError, setTrafficError] = useState(false);

  useEffect(() => {
    let current = true;
    async function load() {
      const client = browserClient();
      const [waitlist, analytics] = await Promise.all([
        client
          ?.from("waitlist")
          .select(
            "email,product_name,product_url,product_description,utm_source,utm_medium,utm_campaign,created_at",
          )
          .order("created_at", { ascending: false }),
        client
          ?.from("analytics_events")
          .select("event_type,path,utm_source,referrer,session_id,created_at")
          .order("created_at", { ascending: false })
          .limit(5000),
      ]);
      if (!current) return;
      if (!waitlist || waitlist.error) {
        setError(
          "Waitlist table is not available yet. Apply the waitlist migration in Supabase, then refresh.",
        );
      } else {
        setRows(waitlist.data as Entry[]);
      }
      if (!analytics || analytics.error) {
        setTrafficError(true);
      } else {
        setEvents(analytics.data as AnalyticsRow[]);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (!rows) return <p role="status">Loading waitlist…</p>;

  const sources = new Map<string, number>();
  for (const row of rows) {
    const source = row.utm_source || "direct / unknown";
    sources.set(source, (sources.get(source) ?? 0) + 1);
  }

  const all = events ?? [];
  const count = (type: string) =>
    all.filter((event) => event.event_type === type).length;
  const visitors = new Set(
    all
      .filter((event) => event.event_type === "page_view")
      .map((event) => event.session_id),
  ).size;
  const conversion =
    visitors > 0 ? Math.round((rows.length / visitors) * 1000) / 10 : null;
  const trafficSources = new Map<string, Set<string>>();
  for (const event of all) {
    if (event.event_type !== "page_view") continue;
    const source = sourceOf(event);
    if (!trafficSources.has(source)) trafficSources.set(source, new Set());
    trafficSources.get(source)?.add(event.session_id);
  }
  const stats: Array<[string, string]> = [
    ["Visitors", trafficError ? "—" : String(visitors)],
    ["Page views", trafficError ? "—" : String(count("page_view"))],
    ["Get started clicks", trafficError ? "—" : String(count("get_started_click"))],
    ["Sign ups", trafficError ? "—" : String(count("signup"))],
    ["Waitlist", `${rows.length} / 50`],
    ["Conversion", conversion === null ? "—" : `${conversion}%`],
  ];

  return (
    <section>
      <style>{waitlistCss}</style>
      <h2>Traffic &amp; waitlist</h2>
      <div className="traffic-stats">
        {stats.map(([label, value]) => (
          <div key={label} className="traffic-stat">
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      {trafficError ? (
        <p role="alert">
          Traffic table is not available yet. Apply the analytics migration
          in Supabase, then refresh. Waitlist data below is unaffected.
        </p>
      ) : (
        <>
          {trafficSources.size > 0 && (
            <p>
              Visitors by source:{" "}
              {[...trafficSources.entries()]
                .sort((a, b) => b[1].size - a[1].size)
                .map(([source, sessions]) => `${source} (${sessions.size})`)
                .join(" · ")}
            </p>
          )}
          {all.length > 0 && (
            <>
              <h3>Recent activity</h3>
              <ul className="traffic-recent">
                {all.slice(0, 20).map((event, index) => (
                  <li key={`${event.created_at}-${index}`}>
                    <span>{eventLabels[event.event_type] ?? event.event_type}</span>
                    <span>{event.path || "/"}</span>
                    <span>{sourceOf(event)}</span>
                    <span>
                      {event.created_at
                        ? new Date(event.created_at).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          })
                        : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <h3>
        {rows.length} pre-registered {rows.length === 1 ? "person" : "people"}
      </h3>
      <p>Goal: 50 pre-registrations before building further.</p>
      {rows.length > 0 && (
        <p>
          By source:{" "}
          {[...sources.entries()]
            .map(([source, count]) => `${source} (${count})`)
            .join(" · ")}
        </p>
      )}
      {rows.length === 0 ? (
        <p>No registrations yet.</p>
      ) : (
        <div className="waitlist-table-wrap">
          <table className="waitlist-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Product</th>
                <th>Source</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.email + row.created_at}>
                  <td>{row.email}</td>
                  <td>
                    {row.product_url ? (
                      <a href={row.product_url} target="_blank" rel="noreferrer">
                        {row.product_name || row.product_url}
                      </a>
                    ) : (
                      row.product_name || "—"
                    )}
                    {row.product_description && <small>{row.product_description}</small>}
                  </td>
                  <td>
                    {[row.utm_source, row.utm_medium, row.utm_campaign]
                      .filter(Boolean)
                      .join(" / ") || "—"}
                  </td>
                  <td>
                    {row.created_at
                      ? new Date(row.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const waitlistCss = `
.waitlist-page{min-height:100dvh;display:grid;place-items:center;padding:24px;background:#f7f7f5;color:#111;font-family:Inter,system-ui,sans-serif}
.waitlist-card{width:min(440px,100%);background:#fff;border:1px solid #e5e5e0;border-radius:20px;padding:36px 32px;box-shadow:0 20px 50px rgba(0,0,0,.06)}
.waitlist-card h1{font-size:28px;letter-spacing:-.02em;margin:20px 0 8px}
.waitlist-card p{color:#555;line-height:1.55;margin:0 0 20px}
.waitlist-card form{display:grid;gap:14px}
.waitlist-card label{display:grid;gap:6px;font-size:14px;font-weight:600}
.waitlist-card label span{color:#888;font-weight:400}
.waitlist-card input,.waitlist-card textarea{font:inherit;font-weight:400;padding:11px 12px;border:1px solid #ddd;border-radius:10px;background:#fff;color:#111}
.waitlist-card button[type=submit]{font:inherit;font-weight:600;padding:12px;border:0;border-radius:10px;background:#1d4ed8;color:#fff;cursor:pointer}
.waitlist-card button[type=submit]:disabled{opacity:.6}
.waitlist-logout{margin-top:18px;background:none;border:0;color:#666;cursor:pointer;font:inherit;padding:0}
.waitlist-table-wrap{overflow-x:auto}
.waitlist-table{width:100%;border-collapse:collapse;font-size:14px}
.waitlist-table th,.waitlist-table td{text-align:left;padding:10px 12px;border-bottom:1px solid #e5e5e0;vertical-align:top}
.waitlist-table td small{display:block;color:#666;margin-top:2px}
.traffic-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin:16px 0}
.traffic-stat{border:1px solid #e5e5e0;border-radius:14px;padding:16px;background:#fff}
.traffic-stat strong{display:block;font-size:26px;letter-spacing:-.02em}
.traffic-stat span{color:#666;font-size:13px}
.traffic-recent{list-style:none;padding:0;margin:0 0 20px;font-size:14px}
.traffic-recent li{display:grid;grid-template-columns:1.2fr 1fr 1fr auto;gap:12px;padding:8px 0;border-bottom:1px solid #eee;color:#444}
.traffic-recent li span:first-child{color:#111;font-weight:600}
@media(max-width:640px){.traffic-recent li{grid-template-columns:1fr auto}}
`;
