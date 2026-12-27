import type { NativeInteraction } from "src/types/NativeInteraction";
import { getNativeObservation } from "src/world/runner/messages/getNativeObservation.fixture";
import type { CallContext } from "src/world/types/CallContext";
import type { LaunchPress } from "src/world/types/LaunchPress";

// The press that opens the app. The SDK keeps it until it is asked and gives it out once, and a press that meets an app which was open before comes live.
export const createLaunch = ({ isInFront }: { isInFront: () => boolean }) => {
  let waiting: LaunchPress | null = null;
  let isUsed = false;
  let isAsked = false;
  let isOpened = false;

  const handleExecution = () => {
    if (isAsked && isInFront()) {
      isOpened = true;
    }
  };

  const take = () => {
    const press = waiting;

    waiting = null;
    isAsked = true;
    handleExecution();

    return press;
  };

  const wrapInitialPort = ({ next, begin, perform }: CallContext) => {
    const read = async (): Promise<NativeInteraction | null> => {
      const call = begin("initial");

      const press = await perform(call, "initial", "invoke", () => {
        call.sampled = next();

        return Promise.resolve(take());
      });

      if (press === null) {
        return null;
      }

      press.handleDelivery();

      return {
        ...getNativeObservation(press.index, `launch-${press.index}`),
        presentation: "provider-controlled",
        provenance: "initial",
        kind: "press",
        action: null,
        input: undefined,
      };
    };

    return read;
  };

  return {
    wrapInitialPort,
    handleExecution,
    canLaunch: () => !isUsed && !isOpened,
    launch: (press: LaunchPress) => {
      isUsed = true;
      waiting = press;
    },
    unread: () => waiting?.index ?? null,
  };
};
