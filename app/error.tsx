"use client";
import "./(public)/public.css";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="public-page">
      <main className="public-main narrow">
        <h1>Something went wrong</h1>
        <p>Try loading this page again.</p>
        <button className="primary-cta" onClick={reset}>
          Try again
        </button>
      </main>
    </div>
  );
}
