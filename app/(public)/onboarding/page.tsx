import Link from "next/link";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Onboarding",
  "Skip setup and open the Phonorix AI demo dashboard.",
  "/onboarding",
  false,
);
export default function Page() {
  return (
    <PublicPage title="Onboarding" narrow>
      <p>Setup is coming soon. You can explore the demo dashboard now.</p>
      <Link className="primary-cta" href="/dashboard">
        Skip to demo dashboard
      </Link>
    </PublicPage>
  );
}
