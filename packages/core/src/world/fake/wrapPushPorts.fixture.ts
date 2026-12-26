import type { MockEndpoint } from "src/types/MockEndpoint";
import type { RegistrationState } from "src/types/RegistrationState";
import type { CallContext } from "src/world/types/CallContext";

export const wrapPushPorts = ({ truth, next, begin, perform }: CallContext) => {
  const call = (op: "push.register" | "push.refresh") => {
    const sdk = begin(op);

    return perform(sdk, "push", "invoke", () => {
      sdk.sampled = next();
      sdk.token = truth.token;

      const registration: RegistrationState<MockEndpoint> = {
        endpoints: [
          { provider: "mock", kind: "mock-token", value: truth.token },
        ],
        freshness: "current",
        subscription: "not-applicable",
      };

      return Promise.resolve(registration);
    });
  };

  return {
    register: () => call("push.register"),
    refresh: () => call("push.refresh"),
  };
};
