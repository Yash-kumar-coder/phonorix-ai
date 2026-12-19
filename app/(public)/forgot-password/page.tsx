import AccountForm from "../../../components/account-form";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Forgot password",
  "Explore Phonorix AI account access and the demo workspace.",
  "/forgot-password",
  false,
);
export default function Page() {
  return (
    <PublicPage title="Forgot password" path="/forgot-password" narrow>
      <AccountForm mode="reset" />
    </PublicPage>
  );
}
