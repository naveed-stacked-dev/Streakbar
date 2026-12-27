import type { Metadata } from "next";
import "./shared/theme.css";
import "./member.css";
import "./shared/portal-nav.css";
export const metadata: Metadata = {
  title: "Streakbar | Member space",
  description: "Training, membership and attendance at Streakbar.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
