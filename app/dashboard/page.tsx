import { redirect } from "next/navigation";
import { authClient, verifiedUser } from "../../lib/auth/server";
import { pageMetadata } from "../../components/public-page";
import { notices, canPost } from "../../lib/scanner/server";
import Site from "../../components/site";
import { WaitlistPage } from "../../components/waitlist";
import { isOwner } from "../../lib/owner";
export const metadata = pageMetadata(
  "Approval Replies",
  "Review, edit and approve replies to public posts.",
  "/dashboard",
  false,
);
export default async function Page() {
  const user = await verifiedUser();
  const client = await authClient();
  if (!user || !client) redirect("/login");
  // Pre-registration phase: normal users see the waitlist page and the
  // dashboard stays locked. Owner accounts keep the full dashboard.
  if (!isOwner(user.email))
    return <WaitlistPage userId={user.id} email={user.email} />;
  const { data, error } = await client
    .from("products")
    .select(
      "name,description,audience,problem,url,competitors,keywords,platforms,scan_message",
    )
    .eq("user_id", user.id)
    .maybeSingle();
  const initial = data
    ? [
        data.name,
        data.description,
        data.audience,
        data.problem,
        data.url,
        data.competitors,
        data.keywords,
      ]
    : undefined;
  return (
    <Site
      userId={user.id}
      email={user.email}
      initial={initial}
      selected={data?.platforms}
      notices={notices()}
      canPost={canPost(user.id)}
      owner
      lastScan={data?.scan_message ? "Last scan · " + data.scan_message : undefined}
      loadFailed={!!error}
    />
  );
}
