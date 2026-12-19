import { Header, Footer } from "./muse/chrome";
import { siteUrl } from "../lib/site-url";
import type { Metadata } from "next";

export function pageMetadata(
  title: string,
  description: string,
  path: string,
  index = true,
): Metadata {
  const url = new URL(path, siteUrl).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index, follow: true },
    openGraph: { title, description, url, images: ["/phonorix-logo.png"] },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/phonorix-logo.png"],
    },
  };
}

export function PublicPage({
  title,
  path,
  narrow,
  children,
}: {
  title: string;
  path?: string;
  narrow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <Header current={path} />
      <main className={narrow ? "public-main narrow" : "public-main"}>
        <h1>{title}</h1>
        {children}
      </main>
      <Footer />
    </>
  );
}
