import { notFound } from "next/navigation";
import Workspace from "../Workspace";
import { pageFor, routes } from "../routes";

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
  return <Workspace page={page} />;
}
