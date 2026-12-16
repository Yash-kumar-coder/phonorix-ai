import { readFileSync } from "node:fs";
import Script from "next/script";

// Build-time copies of the owner's Muse templates. Never interpolate user input.
export default function MusePage({ name }: { name: "landing" | "demo" }) {
  const markup = readFileSync("components/muse/" + name + ".html", "utf8");
  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: markup }} />
      <Script src={"/" + name + ".js"} />
    </>
  );
}
