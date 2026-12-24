import "./fonts.css";
import type { Metadata } from "next";
import { siteUrl } from "../lib/site-url";
import SiteAnalytics from "../components/analytics";

const title = "Phonorix AI — Approval-first marketing";
const description =
  "India's first approval-first organic vibe marketing platform — built for solo founders";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: title, template: "%s | Phonorix AI" },
  description,
  icons: { icon: "/phonorix-logo.png" },
  openGraph: {
    type: "website",
    siteName: "Phonorix AI",
    title,
    description,
    images: [
      {
        url: "/phonorix-logo.png",
        width: 971,
        height: 397,
        alt: "Phonorix AI",
      },
    ],
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}<SiteAnalytics /></body>
    </html>
  );
}
