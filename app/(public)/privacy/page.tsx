import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Privacy Policy",
  "How Phonorix AI handles product and account information.",
  "/privacy",
);
export default function Page() {
  return (
    <PublicPage title="Privacy Policy">
      <p>
        Last updated <time dateTime="2026-12-23">23 December 2026</time>
      </p>
      <div className="public-card">
        <h2>Information you enter</h2>
        <p>
          The public demo uses example conversations. Product details you enter are used to
          display the demo in your browser. Supabase handles email and password authentication.
        </p>
        <h2>Account and product data</h2>
        <p>
          Your email identifies your account. We store your profile name, saved product details
          and platform choices in Supabase. We also store public post excerpts and URLs, intent
          scores, drafts, review decisions and confirmed Reddit comment IDs. Phonorix AI does
          not sell personal data.
        </p>
        <h2>Finding conversations</h2>
        <p>
          Manual and scheduled scans use search terms derived from your product to search
          Reddit and public LinkedIn posts through Exa. When configured, Google Gemini or
          OpenAI processes product details and public text to generate searches, assess intent
          and suggest replies. Keep confidential information out of your product description.
          To pause new scans, turn off both platforms in Product and save.
        </p>
        <h2>Approval and control</h2>
        <p>
          Approval saves a decision. Only a separate confirmed submission sends the approved
          reply to Reddit through a configured account. The optional Chrome extension checks the active LinkedIn profile locally and sends only comments marked Approve &amp; post. We store hashed connection credentials, delivery status, the expected and detected public handles on account mismatch, and available comment links. Revoke access in Settings. The public
          demo never posts.
        </p>
        <h2>Engagement</h2>
        <p>While connected and active, Chrome can revisit posts you replied to and report visible post and comment counts. Views are limited to your own posts. Optional tracked links record an aggregate redirect count for each draft and forward visitors to the saved product URL. Pause or revoke Chrome in Settings to stop collection from LinkedIn.</p>
        <h2>Contact</h2>
        <p>Privacy contact email is pending owner confirmation.</p>
      </div>
    </PublicPage>
  );
}
