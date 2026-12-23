import AccountForm from "../../../components/account-form";
import { PublicPage, pageMetadata } from "../../../components/public-page";
export const metadata = pageMetadata(
  "Get started",
  "Manage access to your Phonorix AI account.",
  "/login",
  false,
);
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ expired?: string }>;
}) {
  const { expired } = await searchParams;
  return (
    <PublicPage title="Get started" path="/login" narrow>
      {expired && (
        <p role="alert">
          That link is invalid or expired. Request a new link in this browser.
        </p>
      )}
      <AccountForm mode="login" />
    </PublicPage>
  );
}
