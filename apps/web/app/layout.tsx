import Link from "next/link";
import "./globals.css";
export const metadata = {
  title: "RideLink | Motorcycle route sharing",
  description: "Preview a simpler way to share motorcycle routes.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link className="brand" href="/">
            <svg
              aria-hidden="true"
              width="39"
              height="35"
              viewBox="0 0 40 36"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinejoin="round"
            >
              <path d="M2 29 15 6l6 11M11 29 26 4l12 25H21l6-10" />
            </svg>
            RideLink
          </Link>
          <nav className="flex items-center gap-6">
            <Link href="/">Home</Link>
            <Link href="/upload">Preview GPX</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="flex justify-between gap-4">
          <span>RideLink · Early preview</span>
          <span>Motorcycle route sharing</span>
        </footer>
      </body>
    </html>
  );
}
