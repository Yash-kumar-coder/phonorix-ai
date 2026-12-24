"use client";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useEffect } from "react";
import { captureUtm, trackEvent } from "../lib/analytics";

// Site-wide traffic analytics (Vercel Web Analytics + Speed Insights).
// Also captures UTM tags and "Get started" clicks, including the static
// landing/demo HTML where React handlers cannot be attached directly.
export default function SiteAnalytics() {
  useEffect(() => {
    captureUtm();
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
