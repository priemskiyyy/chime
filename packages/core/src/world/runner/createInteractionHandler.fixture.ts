import { getMessageIndex } from "src/world/runner/messages/getMessageIndex.fixture";
import type { HandlerCall } from "src/world/types/HandlerCall";
import type { InteractionHandler } from "src/world/types/InteractionHandler";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const createInteractionHandler =
  ({
    world,
    trace,
    consumer,
    react,
  }: Pick<ScriptRun, "world" | "trace" | "consumer"> & {
    react: () => void;
  }): InteractionHandler =>
  async (interaction, context) => {
    const call: HandlerCall = {
      tick: world.next(),
      clock: world.truth.clock,
      scope: consumer.scope,
      delivery: getMessageIndex(interaction.data.conversation.id),
      interaction: { id: interaction.interaction.id },
      ready: consumer.ready,
      registered: consumer.live,
      execution: world.execution(),
      disposed: world.disposed,
      hasThrown: false,
      aborted: null,
      ended: null,
    };

    trace.handlerCalls.push(call);
    context.signal.addEventListener("abort", () => {
      call.aborted = { tick: world.next() };
      react();
    });
    react();

    try {
      await world.hold("handler");
    } catch (error) {
      call.hasThrown = true;

      throw error;
    }

    call.ended = { tick: world.next(), aborted: context.signal.aborted };
  };
