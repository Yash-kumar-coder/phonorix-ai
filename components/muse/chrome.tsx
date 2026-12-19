import Image from "next/image";
/* eslint-disable @next/next/no-html-link-for-pages -- Muse scripts need a fresh document on navigation. */
import "./header.css";

const links = [
  ["Home", "/"],
  ["Demo", "/demo"],
  ["Pricing", "/pricing"],
  ["Log in", "/login"],
];
function Logo() {
  return (
    <a className="brand" href="/" aria-label="Phonorix AI home">
      <Image
        src="/phonorix-logo.png"
        width={971}
        height={397}
        unoptimized
        alt="phonorix ai"
      />
    </a>
  );
}

export function Header({ current }: { current?: string }) {
  const navigation = links.map(([label, href]) => (
    <a
      key={href}
      href={href}
      aria-current={current === href ? "page" : undefined}
    >
      {label}
    </a>
  ));
  return (
    <header className="topbar">
      <div className="topbar-in">
        <Logo />
        <nav className="nav" aria-label="Primary">
          {navigation}
        </nav>
        <details className="mobile-navigation">
          <summary>Menu</summary>
          <nav aria-label="Mobile navigation">{navigation}</nav>
        </details>
        <a className="primary-cta" href="/dashboard">
          Get started
        </a>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div>
        <Logo />
        <p>
          India’s first approval-first organic vibe marketing platform for solo
          founders.
        </p>
      </div>
      <nav aria-label="Product">
        <strong>Product</strong>
        <a href="/demo">Demo</a>
        <a href="/pricing">Pricing</a>
      </nav>
      <nav aria-label="Legal">
        <strong>Legal</strong>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </nav>
      <small>© 2026 Phonorix AI</small>
    </footer>
  );
}
