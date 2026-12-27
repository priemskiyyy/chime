import { violate } from "src/world/oracles/violate.fixture";
import { isPersonGone } from "src/world/trace/isPersonGone.fixture";
import type { HandlerCall } from "src/world/types/HandlerCall";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

// The SDK gives the launch press out a moment before Chime hears of it, and somebody else can be named in between.
const isOnItsWay = (trace: Trace, call: HandlerCall) =>
  trace.deliveries.some(
    ({ index, how }) => index === call.delivery && how === "launch",
  ) &&
  !trace.leavings.some(
    ({ tick, queued }) => tick < call.tick && queued.includes(call.delivery),
  );

// Chime knows no people, only the scope that the application names.
export const checkSignOut = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    if (
      !isPersonGone(trace, call.delivery, call.tick) ||
      isOnItsWay(trace, call)
    ) {
      return [];
    }

    return [
      violate(
        "people.crossed",
        call.delivery,
        `the press of step ${call.delivery} was handled after the person it belonged to had left`,
      ),
    ];
  });
