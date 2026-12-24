"use client";
import { track } from "@vercel/analytics";
import { browserClient } from "./auth/browser";

export type Utm = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
};

export type AnalyticsEvent =
  | "page_view"
  | "get_started_click"
  | "signup"
  | "waitlist_joined";

const UTM_KEY = "phonorix-utm";
const REFERRER_KEY = "phonorix-referrer";
const SESSION_KEY = "phonorix-session";

// Remember where a visitor came from (first touch) so the waitlist row and
// every analytics event can show which marketing link brought them, even
// after signup redirects.
export function captureUtm() {
  try {
    const params = new URLSearchParams(window.location.search);
    const utm: Utm = {};
    for (const key of ["utm_source", "utm_medium", "utm_campaign"] as const) {
      const value = params.get(key)?.trim().slice(0, 100);
      if (value) utm[key] = value;
    }
    if (Object.keys(utm).length && !localStorage.getItem(UTM_KEY))
      localStorage.setItem(UTM_KEY, JSON.stringify(utm));
    const referrer = document.referrer?.slice(0, 300);
    if (
      referrer &&
      !referrer.startsWith(window.location.origin) &&
      !localStorage.getItem(REFERRER_KEY)
    )
      localStorage.setItem(REFERRER_KEY, referrer);
  } catch {
    // Analytics must never break the page.
  }
}

export function storedUtm(): Utm {
  try {
    return JSON.parse(localStorage.getItem(UTM_KEY) ?? "{}") as Utm;
  } catch {
    return {};
  }
}

function storedReferrer(): string | null {
  try {
    return localStorage.getItem(REFERRER_KEY);
  } catch {
    return null;
  }
}

// Anonymous per-browser session id so the owner can count unique visitors.
// No personal data is attached to it.
function sessionId(): string {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "unknown-session";
  }
}

// Record an event in our own Supabase table (shown in the owner Waitlist
// tab) and in Vercel Analytics. Failures are silent: if the table is not
// migrated yet, the page must keep working exactly as before.
export function trackEvent(
  name: AnalyticsEvent,
  data?: Record<string, string>,
) {
  try {
    track(name, { ...storedUtm(), ...data });
  } catch {
    // Ignore analytics failures.
  }
  try {
    const client = browserClient();
    if (!client) return;
    void client
      .from("analytics_events")
      .insert({
        event_type: name,
        path: window.location.pathname.slice(0, 300),
        ...storedUtm(),
        referrer: storedReferrer(),
        session_id: sessionId(),
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    // Ignore analytics failures.
  }
}
