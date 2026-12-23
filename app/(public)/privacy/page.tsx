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
        Last updated <time dateTime="2026-12-19">19 December 2026</time>
      </p>
      <div className="public-card">
        <h2>Information you enter</h2>
        <p>
          The public demo uses example conversations. Product details you enter
          are used to display the demo in your browser. When configured,
          Supabase handles email and password authentication.
        </p>
        <h2>Account and product data</h2>
        <p>
          Your email identifies your account. We store your profile name, saved
          product details and platform choices in Supabase. The dashboard uses
          those details to prepare example replies. Phonorix AI does not sell
          personal data.
        </p>
        <h2>Approval and control</h2>
        <p>
          Nothing posts without your approval. LinkedIn sharing is manual, and
          the demo never posts.
        </p>
        <h2>Contact</h2>
        <p>Privacy contact email is pending owner confirmation.</p>
      </div>
    </PublicPage>
  );
}
