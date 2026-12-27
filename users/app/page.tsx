import { redirect } from "next/navigation";

import type { Metadata } from "next";
import Homepage from "./Homepage";

const title = "Streakbar | Show up. Train. Keep your streak.";
const description =
  "Find your gym, plan your workouts, and track every visit with Streakbar.";
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_MEMBER_URL || "http://localhost:3000",
  ),
  title,
  description,
  openGraph: {
    title,
    description,
    images: [
      {
        url: "/home-share.png",
        width: 1200,
        height: 630,
        alt: "Streakbar ? Show up. Train. Keep your streak.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/home-share.png"],
  },
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const entry of ([] as string[]).concat(value ?? []))
      query.append(key, entry);
  }
  const gym = query.get("gym");
  if (gym && gym !== "." && gym !== "..") {
    query.delete("gym");
    const suffix = query.size ? "?" + query.toString() : "";
    redirect("/discover-gyms/" + encodeURIComponent(gym) + suffix);
  }
  if (query.has("scan")) redirect("/today?" + query.toString());
  return (
    <Homepage
      workspaceUrl={"/today" + (query.size ? "?" + query.toString() : "")}
    />
  );
}
