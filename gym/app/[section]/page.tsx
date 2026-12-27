import { notFound } from "next/navigation";
import Workspace from "../Workspace";
import { pageFor, routes } from "../routes";
import { Suspense } from "react";

export const dynamicParams = false;

export function generateStaticParams() {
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
