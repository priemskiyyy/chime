import type { MockEndpoint } from "src/types/MockEndpoint";
import type { NativePorts } from "src/types/NativePorts";
import { wrapBadgePorts } from "src/world/fake/wrapBadgePorts.fixture";
import { wrapDisplayPorts } from "src/world/fake/wrapDisplayPorts.fixture";
import { wrapPermissionPorts } from "src/world/fake/wrapPermissionPorts.fixture";
import { wrapPushPorts } from "src/world/fake/wrapPushPorts.fixture";
import { wrapSchedulePorts } from "src/world/fake/wrapSchedulePorts.fixture";
import type { CallContext } from "src/world/types/CallContext";
import type { MockConnection } from "src/world/types/MockConnection";

export const connectPorts = (
  context: CallContext,
  connection: MockConnection,
  initial: NonNullable<MockConnection["ports"]["initial"]>,
): MockConnection => {
  const { ports } = connection;
  const call = context.begin("ready");

  const ready = context.perform(call, "ready", "invoke", () => {
    call.sampled = context.next();

    return connection.ready;
  });

  const wrapped: NativePorts<MockEndpoint> = {
    initial,
    permissions: wrapPermissionPorts(context, ports),
    push: wrapPushPorts(context),
    ...wrapDisplayPorts(context, ports),
    ...wrapSchedulePorts(context, ports),
    badge: wrapBadgePorts(context),
  };

  return { ...connection, ready, ports: wrapped };
};
