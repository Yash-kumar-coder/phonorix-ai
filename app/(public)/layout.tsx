import "./public.css";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="public-page">{children}</div>;
}
