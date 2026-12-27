import { notFound } from "next/navigation";
import Workspace from "../Workspace";
import { pageFor, routes } from "../routes";
import { Suspense } from "react";

export function generateStaticParams() {
  // Avoid concurrent prerender-manifest writes during development startup.
  if (process.env.NODE_ENV === "development") return [];
  return Object.values(routes).map((section) => ({ section }));
}

export default async function PortalPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const page = pageFor((await params).section);
  if (!page) notFound();
  return <Suspense><Workspace page={page} /></Suspense>;
}
