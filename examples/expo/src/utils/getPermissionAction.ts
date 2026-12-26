import type { PermissionSnapshot } from "@priemskiyyy/chime";
import { match } from "ts-pattern";

type PermissionAction = "ask" | "open-settings" | "explain-settings";

/** What the Permission card offers. A denial the system will not ask about again leaves Settings as the only way back: a real device opens it, and the simulated phone, which has no Settings app, explains. Anything else can still be asked, or has nothing to ask. */
export const getPermissionAction = ({
  permission,
  simulated,
}: {
  permission: PermissionSnapshot;
  simulated: boolean;
}): PermissionAction =>
  match<PermissionSnapshot, PermissionAction>(permission)
    .with({ authorization: "denied", canAsk: "no" }, () => {
      if (simulated) {
        return "explain-settings";
      }

      return "open-settings";
    })
    .otherwise(() => "ask");
