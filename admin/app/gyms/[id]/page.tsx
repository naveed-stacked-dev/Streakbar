import RecordDetails from "../../RecordDetails";

export default async function Details({ params }: { params: Promise<{ id: string }> }) {
  return <RecordDetails kind="gyms" id={(await params).id} />;
}
