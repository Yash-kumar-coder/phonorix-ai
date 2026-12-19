"use client";
import { PublicPage } from "../components/public-page";
import "./(public)/public.css";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="public-page">
      <PublicPage title="Something went wrong" narrow>
        <p>Try loading this page again.</p>
        <button className="primary-cta" onClick={reset}>
          Try again
        </button>
      </PublicPage>
    </div>
  );
}
