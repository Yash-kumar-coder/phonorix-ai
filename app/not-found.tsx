import Link from "next/link";
import { PublicPage } from "../components/public-page";
import "./(public)/public.css";
export default function NotFound() {
  return (
    <div className="public-page">
      <PublicPage title="Page not found" narrow>
        <p>
          That page may have moved. You can return home or explore the demo.
        </p>
        <Link className="primary-cta" href="/">
          Back to home
        </Link>
      </PublicPage>
    </div>
  );
}
