import Link from "next/link";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Pricing",
  "Explore Phonorix AI during beta and see what is available today.",
  "/pricing",
);
export default function Page() {
  return (
    <PublicPage title="Free while we’re in beta" path="/pricing">
      <p>Try approval-first marketing for Reddit and LinkedIn.</p>
      <div className="plan-grid">
        <section className="public-card">
          <h2>Free while we’re in beta</h2>
          <p>
            Explore example conversations, edit drafted replies, and decide
            which ones to approve.
          </p>
          <Link className="primary-cta" href="/dashboard">
            Get started
          </Link>
        </section>
        <section className="public-card">
          <h2>Paid plans — Later</h2>
          <p>
            Paid plans and billing are unavailable. Pricing will be announced
            when plans are ready.
          </p>
        </section>
      </div>
      <section className="public-card">
        <h2>From setup to your first reply</h2>
        <ol>
          <li>Describe your product.</li>
          <li>Choose Reddit, LinkedIn, or both.</li>
          <li>
            Review sample conversations and replies in the demo workspace.
          </li>
        </ol>
      </section>
      <h2>Frequently asked questions</h2>
      <details>
        <summary>Do I need a payment card?</summary>
        <p>No payment information is collected.</p>
      </details>
      <details>
        <summary>Can I publish from the demo?</summary>
        <p>
          The demo never publishes. LinkedIn is assisted and requires manual
          sharing.
        </p>
      </details>
      <details>
        <summary>Which platforms are supported?</summary>
        <p>
          Reddit and LinkedIn are supported in the demo. X, Indie Hackers and
          Product Hunt are coming soon.
        </p>
      </details>
      <p>
        <Link className="primary-cta" href="/dashboard">
          Get started
        </Link>
      </p>
    </PublicPage>
  );
}
