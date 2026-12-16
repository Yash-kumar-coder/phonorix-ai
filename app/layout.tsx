import "./fonts.css";
export const metadata = {
  title: "Phonorix AI — Approval-first marketing",
  description:
    "India's first approval-first organic vibe marketing platform — built for solo founders",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
