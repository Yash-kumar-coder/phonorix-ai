import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Terms",
  "Terms for using the Phonorix AI beta and approval workflow.",
  "/terms",
);
export default function Page() {
  return (
    <PublicPage title="Terms">
      <p>
        Last updated <time dateTime="2026-12-23">23 December 2026</time>
      </p>
      <div className="public-card">
        <h2>Beta service</h2>
        <p>
          Phonorix AI is provided as is during beta. Features may change. AI scores and replies
          can be inaccurate. Check the original post, facts and community rules before sharing.
        </p>
        <h2>Approval and posting</h2>
        <p>
          Nothing posts without your approval. You are responsible for messages you choose to
          publish and for following platform and community rules. LinkedIn automation may violate platform rules and trigger restrictions. Only use the extension where permitted.
        </p>
        <h2>Acceptable use</h2>
        <p>
          Do not use Phonorix AI to spam, mislead, impersonate others, or violate community
          rules.
        </p>
      </div>
    </PublicPage>
  );
}
