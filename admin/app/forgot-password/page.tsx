import PasswordRecovery from "../../../users/app/shared/PasswordRecovery";
import { base } from "../shared/api";

export default function Page() {
  return <PasswordRecovery portal="admin" reset={false} base={base} />;
}
