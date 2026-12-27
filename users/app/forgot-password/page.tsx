import PasswordRecovery from "../shared/PasswordRecovery";
import { base } from "../shared/api";

export default function Page() {
  return <PasswordRecovery portal="users" reset={false} base={base} />;
}
