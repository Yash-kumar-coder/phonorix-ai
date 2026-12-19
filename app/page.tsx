import { pageMetadata } from "../components/public-page";
import MusePage from "../components/muse/page";
import "./landing.css";
export const metadata = pageMetadata("Approval-first organic marketing", "Find the conversations where customers are asking for help.", "/");
export default function Page() {
  return <MusePage name="landing" />;
}
