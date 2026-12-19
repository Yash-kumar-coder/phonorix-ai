import Onboarding from "../../../components/onboarding";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Set up your product",
  "Try the Phonorix AI setup and scan preview with demo data.",
  "/onboarding",
  false,
);
export default function Page() {
  return (
    <PublicPage title="Set up your product" narrow>
      <Onboarding />
    </PublicPage>
  );
}
