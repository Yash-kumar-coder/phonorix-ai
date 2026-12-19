import Image from "next/image";
import { readFileSync } from "node:fs";
import Script from "next/script";

import "./header.css";

function Header({ home }: { home: boolean }) {
  const homeUrl = home ? "#top" : "/";
  return (
    <header className="topbar">
      <div className="topbar-in">
        <a className="brand" href={homeUrl} aria-label="Phonorix AI home">
          <Image unoptimized priority width={971} height={397} src="/phonorix-logo.png" alt="phonorix ai" />
        </a>
        <nav className="nav" aria-label="Primary">
          <a href={homeUrl} aria-current={home ? "page" : undefined}>Home</a>
          <a href="/demo/" aria-current={home ? undefined : "page"}>Demo</a>
        </nav>
        <a className="btn btn-cobalt" href="/dashboard/">Get started</a>
      </div>
    </header>
  );
}

// Build-time copies of the owner's Muse templates. Never interpolate user input.
export default function MusePage({ name }: { name: "landing" | "demo" }) {
  const markup = readFileSync("components/muse/" + name + ".html", "utf8");
  return (
    <>
      <Header home={name === "landing"} />
      <div dangerouslySetInnerHTML={{ __html: markup }} />
      <Script src={"/" + name + ".js"} />
    </>
  );
}
