import { redirect } from "next/navigation";
import { verifiedUser } from "../../lib/auth/server";
import { pageMetadata } from "../../components/public-page";
import Site from "../../components/site";
export const metadata = pageMetadata(
  "Demo dashboard",
  "Review, edit and approve example replies.",
  "/dashboard",
  false,
);
export default async function Page() {
  if (!(await verifiedUser())) redirect("/login");
  return <Site />;
}
