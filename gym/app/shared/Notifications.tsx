"use client";
import NotificationPanel from "../../../users/app/shared/Notifications";
import { api } from "./api";

export default function Notifications({ gym, go }: {
  gym: string;
  go: (page: string) => void;
}) {
  return <NotificationPanel key={gym} gym={gym} request={api} go={go} />;
}
