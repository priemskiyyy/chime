import { getMessageIndex } from "src/world/runner/messages/getMessageIndex.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const listenToChime = ({ world, trace, interactions }: ScriptRun) => {
  const { chime } = world;

  chime.permissions.subscribe(() => {
    const snapshot = chime.permissions.get();
    const { alert, sound, badge } = snapshot.settings;

    trace.notes.push({
      tick: world.next(),
      authorization: snapshot.authorization,
      canAsk: snapshot.canAsk,
      settings: `${alert}/${sound}/${badge}`,
      status: snapshot.status,
      refreshing: snapshot.refreshing,
      error: snapshot.error?.code ?? null,
      checked: snapshot.checked?.at ?? null,
    });
  });

  chime.events.on("received", ({ notification, origin }) => {
    trace.received.push({
      tick: world.next(),
      delivery: getMessageIndex(notification.data.conversation.id),
      origin,
    });
  });

  chime.events.on("interaction", ({ interaction }) => {
    interactions.set(
      interaction.interaction.id,
      getMessageIndex(interaction.data.conversation.id),
    );
  });
};
