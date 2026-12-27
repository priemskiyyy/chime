import { getMessageIndex } from "src/world/runner/messages/getMessageIndex.fixture";
import { reactInside } from "src/world/runner/reactInside.fixture";
import type { ScriptRun } from "src/world/types/ScriptRun";

export const listenToChime = (run: ScriptRun) => {
  const { world, trace, interactions, dropped } = run;
  const { chime } = world;

  const react = () => {
    reactInside(run);
  };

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
    react();
  });

  chime.events.on("received", ({ notification, origin }) => {
    trace.received.push({
      tick: world.next(),
      delivery: getMessageIndex(notification.data.conversation.id),
      origin,
    });
    react();
  });

  chime.events.on("interaction", ({ interaction }) => {
    const delivery = getMessageIndex(interaction.data.conversation.id);

    interactions.set(interaction.interaction.id, delivery);

    // The queue tells its observers before this event does, and one of them may have dropped it by then.
    if (dropped.has(interaction.interaction.id)) {
      trace.discarded.add(delivery);
    }

    react();
  });

  chime.interactions.subscribe(react);
  chime.push.subscribe(react);
  chime.badge.subscribe(react);
  chime.status.subscribe(react);
  chime.events.on("registrationChanged", react);
  chime.events.on("error", react);
  world.onForeground(react);
};
