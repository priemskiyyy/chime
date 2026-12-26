import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NotificationRef } from "src/types/NotificationRef";
import { getEnvelopeCommand } from "src/world/fake/getEnvelopeCommand.fixture";
import type { CallContext } from "src/world/types/CallContext";
import type { MockConnection } from "src/world/types/MockConnection";

export const wrapSchedulePorts = (
  { truth, next, begin, perform }: CallContext,
  { schedule, scheduled }: MockConnection["ports"],
) => ({
  ...(schedule === undefined
    ? {}
    : {
        schedule: (
          request: NativeNotificationRequest,
          trigger: { at: number },
        ) => {
          const call = begin("schedule");

          call.command = getEnvelopeCommand(request.envelope);
          call.ref = request.ref.id;
          call.trigger = trigger.at;
          call.authorization = truth.permission;

          return perform(call, "schedule", "release", () => {
            call.sampled = next();

            return schedule(request, trigger);
          });
        },
      }),
  ...(scheduled === undefined
    ? {}
    : {
        scheduled: {
          list: scheduled.list,
          cancel: (ref: NotificationRef) => {
            const call = begin("cancel");

            call.ref = ref.id;

            return perform(call, null, "invoke", () => {
              call.sampled = next();

              return scheduled.cancel(ref);
            });
          },
        },
      }),
});
