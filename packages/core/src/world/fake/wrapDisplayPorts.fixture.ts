import type { NativeNotificationRequest } from "src/types/NativeNotificationRequest";
import type { NotificationRef } from "src/types/NotificationRef";
import { getEnvelopeCommand } from "src/world/fake/getEnvelopeCommand.fixture";
import type { CallContext } from "src/world/types/CallContext";
import type { MockConnection } from "src/world/types/MockConnection";

export const wrapDisplayPorts = (
  { truth, next, begin, perform }: CallContext,
  { display, displayed }: MockConnection["ports"],
) => ({
  ...(display === undefined
    ? {}
    : {
        display: (request: NativeNotificationRequest) => {
          const call = begin("display");

          call.command = getEnvelopeCommand(request.envelope);
          call.ref = request.ref.id;
          call.authorization = truth.permission;

          return perform(call, "display", "release", () => {
            call.sampled = next();

            return display(request);
          });
        },
      }),
  ...(displayed === undefined
    ? {}
    : {
        displayed: {
          list: displayed.list,
          dismiss: (ref: NotificationRef) => {
            const call = begin("dismiss");

            call.ref = ref.id;

            return perform(call, null, "invoke", () => {
              call.sampled = next();

              return displayed.dismiss(ref);
            });
          },
        },
      }),
});
