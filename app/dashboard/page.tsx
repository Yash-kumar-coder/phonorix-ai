import { redirect } from "next/navigation";
import { authClient, verifiedUser } from "../../lib/auth/server";
import { pageMetadata } from "../../components/public-page";
import Site from "../../components/site";
export const metadata = pageMetadata(
  "Demo dashboard",
  "Review, edit and approve example replies.",
  "/dashboard",
  false,
);
export default async function Page() {
  const user = await verifiedUser();
  const client = await authClient();
  if (!user || !client) redirect("/login");
  const { data, error } = await client
    .from("products")
    .select(
      "name,description,audience,problem,url,competitors,keywords,platforms",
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
      loadFailed={!!error}
    />
  );
}
