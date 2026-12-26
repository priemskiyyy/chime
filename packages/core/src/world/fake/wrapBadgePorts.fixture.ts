import type { NativeResult } from "src/types/NativeResult";
import { commandOwner } from "src/world/fake/commandOwner.fixture";
import type { CallContext } from "src/world/types/CallContext";

const accepted: NativeResult<undefined> = {
  status: "accepted",
  value: undefined,
};

export const wrapBadgePorts = ({
  truth,
  next,
  record,
  begin,
  perform,
}: CallContext) => ({
  read: () => {
    const call = begin("badge.read");

    call.command = commandOwner.getStore() ?? null;

    return perform(call, "badge-read", "invoke", () => {
      call.sampled = next();
      call.badge = truth.badge;

      return Promise.resolve(truth.badge);
    });
  },
  set: (count: number) => {
    const call = begin("badge.set");

    call.command = commandOwner.getStore() ?? null;

    return perform(call, "badge-set", "release", () => {
      call.sampled = next();
      call.badge = count;
      truth.badge = count;
      record("badge", "sdk", count);

      return Promise.resolve(accepted);
    });
  },
});
