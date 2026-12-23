import AccountForm from "../../../components/account-form";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Forgot password",
  "Manage access to your Phonorix AI account.",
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
