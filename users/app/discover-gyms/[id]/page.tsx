import Workspace from "../../Workspace";

export default async function GymProfile({ params }: { params: Promise<{ id: string }> }) {
  return <Workspace page="Discover gyms" detailId={(await params).id} />;
}
