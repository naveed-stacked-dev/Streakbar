import { redirect } from "next/navigation";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const entry of ([] as string[]).concat(value ?? [])) query.append(key, entry);
  }
  redirect("/overview" + (query.size ? "?" + query.toString() : ""));
}
