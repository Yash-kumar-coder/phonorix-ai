import AccountForm from "../../../components/account-form";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Create account",
  "Explore Phonorix AI account access and the demo workspace.",
  "/signup",
  false,
);
export default function Page() {
  return (
    <PublicPage title="Create account" path="/signup" narrow>
      <AccountForm mode="signup" />
    </PublicPage>
  );
}
