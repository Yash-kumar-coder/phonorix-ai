"use client";
import { track } from "@vercel/analytics";

export type Utm = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
};

const KEY = "phonorix-utm";

// Remember where a visitor came from (first touch) so the waitlist row can
// show which marketing link brought them, even after signup redirects.
export function captureUtm() {
  try {
    const params = new URLSearchParams(window.location.search);
    const utm: Utm = {};
    for (const key of ["utm_source", "utm_medium", "utm_campaign"] as const) {
      const value = params.get(key)?.trim().slice(0, 100);
      if (value) utm[key] = value;
    }
    if (Object.keys(utm).length && !localStorage.getItem(KEY))
      localStorage.setItem(KEY, JSON.stringify(utm));
  } catch {
    // Analytics must never break the page.
  }
}

export function storedUtm(): Utm {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Utm;
  } catch {
    return {};
  }
}

export function trackEvent(
  name: "get_started_click" | "signup" | "waitlist_joined",
  data?: Record<string, string>,
) {
  try {
    track(name, { ...storedUtm(), ...data });
  } catch {
    // Ignore analytics failures.
  }
}
