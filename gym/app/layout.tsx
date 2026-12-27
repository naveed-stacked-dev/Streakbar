import type { Metadata } from "next";
import "./shared/theme.css";
import "./shared/portal.css";
import "./workspace.css";
import "../../users/app/shared/portal-nav.css";
export const metadata: Metadata = {
  title: "Streakbar | gym portal",
  description: "Training, membership and attendance at Streakbar.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
