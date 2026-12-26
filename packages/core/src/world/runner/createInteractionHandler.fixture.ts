import { getMessageIndex } from "src/world/runner/messages/getMessageIndex.fixture";
import type { HandlerCall } from "src/world/types/HandlerCall";
import type { InteractionHandler } from "src/world/types/InteractionHandler";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const createInteractionHandler =
  ({
    world,
    trace,
    consumer,
  }: Pick<ScriptRun, "world" | "trace" | "consumer">): InteractionHandler =>
  async (interaction, context) => {
    const call: HandlerCall = {
      tick: world.next(),
      clock: world.truth.clock,
      delivery: getMessageIndex(interaction.data.conversation.id),
      interaction: { id: interaction.interaction.id },
      ready: consumer.ready,
      registered: consumer.live,
      execution: world.execution(),
      disposed: world.disposed,
      ended: null,
    };

    trace.handlerCalls.push(call);
    await world.hold("handler");
    call.ended = { tick: world.next(), aborted: context.signal.aborted };
  };
