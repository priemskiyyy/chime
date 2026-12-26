import { DEFAULT_INTERACTION_TIMEOUT } from "src/utils/constants/defaults";
import { violate } from "src/world/oracles/violate.fixture";
import { getExecutionChange } from "src/world/trace/getExecutionChange.fixture";
import type { HandlerCall } from "src/world/types/HandlerCall";
import type { Trace } from "src/world/types/Trace";
import type { Violation } from "src/world/types/Violation";

const getAttempt = (trace: Trace, call: HandlerCall) =>
  trace.handlerCalls.filter(
    ({ interaction, tick }) =>
      interaction.id === call.interaction.id && tick <= call.tick,
  ).length;

export const checkHandlerAbandonment = (trace: Trace): Violation[] =>
  trace.handlerCalls.flatMap((call) => {
    const { ended } = call;

    if (ended === null) {
      return [];
    }

    const label = `handler call for step ${call.delivery}`;

    const inside = trace.changes.filter(
      ({ tick }) => tick > call.tick && tick < ended.tick,
    );

    const away = inside.some(({ what, value }) => {
      if (what !== "execution") {
        return false;
      }

      const { runtime, visibility } = getExecutionChange(value);

      return runtime === "headless" || visibility === "background";
    });

    const changed = inside.some(
      ({ what }) => what === "consumer" || what === "dispose",
    );

    const late = inside.some(
      ({ what, value }) =>
        what === "clock" &&
        Number(value) - call.clock >= DEFAULT_INTERACTION_TIMEOUT,
    );

    const disposed = (trace.disposal?.tick ?? Infinity) < ended.tick;
    const explained = away || changed || late || disposed;

    if (ended.aborted && !explained) {
      return [
        violate(
          "handler.aborted-unexplained",
          call.delivery,
          `${label} was abandoned although the world only made the app inactive or active and the consumer held still`,
        ),
      ];
    }

    if (!ended.aborted && away) {
      return [
        violate(
          "handler.not-abandoned",
          call.delivery,
          `${label} kept running after the world took the app away`,
        ),
      ];
    }

    if (ended.aborted) {
      return [];
    }

    const attempt = getAttempt(trace, call);

    const left = trace.observations
      .filter(
        ({ tick }) =>
          tick > ended.tick && tick < (trace.disposal?.tick ?? Infinity),
      )
      .flatMap(({ interactions }) =>
        interactions.filter(
          ({ id, attempts }) =>
            id === call.interaction.id && attempts === attempt,
        ),
      )
      .at(0);

    if (left === undefined) {
      return [];
    }

    return [
      violate(
        "handler.not-removed",
        call.delivery,
        `${label} finished and its record is still ${left.state}`,
      ),
    ];
  });
