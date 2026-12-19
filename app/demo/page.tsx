import { pageMetadata } from "../../components/public-page";
import MusePage from "../../components/muse/page";
import "./demo.css";
export const metadata = pageMetadata("Interactive demo", "Try the example Reddit and LinkedIn replies before approving anything.", "/demo");
export default function Page() {
  return <MusePage name="demo" />;
}
