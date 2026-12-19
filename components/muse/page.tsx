import { readFileSync } from "node:fs";
import Script from "next/script";

import { Header, Footer } from "./chrome";

// Build-time copies of the owner's Muse templates. Never interpolate user input.
export default function MusePage({ name }: { name: "landing" | "demo" }) {
  const markup = readFileSync("components/muse/" + name + ".html", "utf8");
  return (
    <>
      <Header current={name === "landing" ? "/" : "/demo"} />
      <div dangerouslySetInnerHTML={{ __html: markup }} />
      <Footer />
      <Script src={"/" + name + ".js"} />
    </>
  );
}
