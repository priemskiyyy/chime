import { getPermissionState } from "src/world/fake/getPermissionState.fixture";
import type { CallContext } from "src/world/types/CallContext";
import type { MockConnection } from "src/world/types/MockConnection";

export const wrapPermissionPorts = (
  { truth, next, record, begin, perform }: CallContext,
  { permissions }: MockConnection["ports"],
) => ({
  read: () => {
    const call = begin("permission.read");

    return perform(call, "permission-read", "invoke", () => {
      call.sampled = next();
      call.authorization = truth.permission;

      return Promise.resolve(getPermissionState(truth.permission));
    });
  },
  request: () => {
    const call = begin("permission.request");
    const prompting = truth.permission === "not-determined";

    return perform(
      call,
      "permission-request",
      prompting ? "release" : "invoke",
      () => {
        call.sampled = next();

        if (truth.permission === "not-determined") {
          truth.permission = truth.answer;
          record("permission", "prompt", truth.answer);
        }

        call.authorization = truth.permission;

        return Promise.resolve(getPermissionState(truth.permission));
      },
    );
  },
  ...(permissions?.settings === undefined
    ? {}
    : { settings: permissions.settings }),
});
