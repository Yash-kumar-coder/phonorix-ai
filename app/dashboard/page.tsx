import { pageMetadata } from "../../components/public-page";
import Site from "../../components/site";
export const metadata = pageMetadata("Demo dashboard", "Review, edit and approve example replies.", "/dashboard", false);
export default function Page() {
  return <Site />;
}
