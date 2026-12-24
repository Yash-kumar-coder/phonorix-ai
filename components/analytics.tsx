"use client";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { captureUtm, trackEvent } from "../lib/analytics";

// Site-wide traffic analytics: Vercel Web Analytics + Speed Insights, plus
// our own first-party events (page views, Get started clicks) stored in
// Supabase for the owner Waitlist tab. Also captures UTM tags, including
// on the static landing/demo HTML where React handlers cannot attach.
export default function SiteAnalytics() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    captureUtm();
    if (pathname && lastPath.current !== pathname) {
      lastPath.current = pathname;
      trackEvent("page_view");
    }
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = (event.target as HTMLElement).closest?.("a");
      if (
        link &&
        link.getAttribute("href") === "/login" &&
        link.textContent?.trim().startsWith("Get started")
      )
        trackEvent("get_started_click");
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return (
    <>
      <Analytics />
      <SpeedInsights />
    </>
  );
}
