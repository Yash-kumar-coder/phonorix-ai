import { redirect } from "next/navigation";
import { verifiedUser } from "../../../lib/auth/server";
import AccountForm from "../../../components/account-form";
import { PublicPage, pageMetadata } from "../../../components/public-page";

export const metadata = pageMetadata(
  "Update password",
  "Choose a new password.",
  "/update-password",
  false,
);
export default async function Page() {
  if (!(await verifiedUser())) redirect("/forgot-password");
  return (
    <PublicPage title="Update password" narrow>
      <AccountForm mode="update" />
    </PublicPage>
  );
}
