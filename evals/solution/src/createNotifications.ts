import { Chime } from "@priemskiyyy/chime";
import type { NotificationAdapter } from "@priemskiyyy/chime";
import { schema } from "src/schema";
import type { Api, Screens, Session } from "src/services";

export const createNotifications = ({
  adapter,
  session,
  screens,
  api,
}: {
  adapter: NotificationAdapter;
  session: Session;
  screens: Screens;
  api: Api;
}) => {
  const chime = new Chime({ adapter, schema });
  let person = session.get()?.id ?? null;

  const consumer = chime.interactions.consume(
    async (interaction, { signal }) => {
      const owner = interaction.audience?.user?.id;

      if (
        interaction.type !== "message" ||
        (owner !== undefined && owner !== person)
      ) {
        return;
      }

      const { conversationId } = interaction.data;

      await api.loadConversation(conversationId);

      if (!signal.aborted) {
        screens.openConversation(conversationId);
      }
    },
    { ready: false, scope: null },
  );

  const update = () => {
    consumer.update({
      ready: person !== null && screens.isMounted(),
      scope: person,
    });
  };

  const handleSession = () => {
    const last = person;

    person = session.get()?.id ?? null;

    if (last !== null && last !== person) {
      // First the consumer: a tap that is being handled cannot be discarded.
      consumer.update({ ready: false, scope: null });

      for (const { id } of chime.interactions.get()) {
        chime.interactions.discard(id).catch(console.error);
      }
    }

    update();
  };

  const stops = [
    session.subscribe(handleSession),
    screens.subscribe(update),
    chime.events.on("registrationChanged", ({ endpoints, freshness }) => {
      if (person === null || freshness === "stale") {
        return;
      }

      for (const { value } of endpoints) {
        api.bindDevice(person, value).catch(console.error);
      }
    }),
  ];

  update();
  chime.start().then((report) => {
    if (report.status === "failed") {
      console.warn(report.error.code);
    }
  }, console.error);

  return {
    turnOn: async () => {
      const { authorization } = await chime.permissions.request();

      if (authorization !== "denied") {
        await chime.push.register();
      }
    },
    retryFailed: async () => {
      for (const { id, state } of chime.interactions.get()) {
        if (state === "failed") {
          await chime.interactions.retry(id);
        }
      }
    },
    dispose: () => {
      for (const stop of stops) {
        stop();
      }

      chime.dispose();
    },
  };
};
