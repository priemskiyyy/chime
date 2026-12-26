import type { Change } from "src/world/types/Change";
import type { RecordChange } from "src/world/types/RecordChange";
import type { SdkCall } from "src/world/types/SdkCall";
import type { SdkOp } from "src/world/types/SdkOp";
import type { WorldTruth } from "src/world/types/WorldTruth";

export const createWorldLog = ({
  truth,
  isDisposed,
}: {
  truth: WorldTruth;
  isDisposed: () => boolean;
}) => {
  const calls: SdkCall[] = [];
  const changes: Change[] = [];
  let tick = 0;

  const next = () => {
    tick += 1;

    return tick;
  };

  const record: RecordChange = (what, cause, value) => {
    changes.push({ tick: next(), what, cause, value });
  };

  const begin = (op: SdkOp): SdkCall => {
    const call: SdkCall = {
      op,
      invoked: next(),
      sampled: null,
      delivered: null,
      outcome: "pending",
      mode: "ok",
      disposed: isDisposed(),
      clock: truth.clock,
      authorization: null,
      token: null,
      badge: null,
      command: null,
      ref: null,
      trigger: null,
    };

    calls.push(call);

    return call;
  };

  return { calls, changes, next, record, begin };
};
