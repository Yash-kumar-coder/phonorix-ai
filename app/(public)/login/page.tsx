import AccountForm from "../../../components/account-form";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Get started",
  "Explore Phonorix AI account access and the demo workspace.",
  "/login",
  false,
);
export default function Page() {
  return (
    <PublicPage title="Get started" path="/login" narrow>
      <AccountForm mode="login" />
    </PublicPage>
  );
}
