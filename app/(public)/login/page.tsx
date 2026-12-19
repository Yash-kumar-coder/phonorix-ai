import AccountForm from "../../../components/account-form";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Log in",
  "Explore Phonorix AI account access and the demo workspace.",
  "/login",
  false,
);
export default function Page() {
  return (
    <PublicPage title="Log in" path="/login" narrow>
      <AccountForm mode="login" />
    </PublicPage>
  );
}
