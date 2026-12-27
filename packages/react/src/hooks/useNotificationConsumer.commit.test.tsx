import { Chime } from "@priemskiyyy/chime";
import type {
  NotificationAdapter,
  NotificationSchema,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { ChimeProvider } from "src/context/ChimeProvider";
import { useNotificationConsumer } from "src/hooks/useNotificationConsumer";
import { expect, test } from "vitest";
import { z } from "zod";

const schema = { message: z.string() };

// Long enough for every effect that React left for later.
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// Rendered as an application is, without `act`, which would run every effect at once and hide what lies between a commit and its passive effects.
const createScreen = async () => {
  const mock = createMockAdapter({ schema });

  const chime = new Chime<NotificationSchema, NotificationAdapter>({
    adapter: mock.adapter,
    schema,
  });

  const root = createRoot(document.createElement("div"));
  const handled: string[] = [];

  let commit = () => {};

  const Consumer = ({ user, ready }: { user: string; ready: boolean }) => {
    useNotificationConsumer(
      async () => {
        handled.push(user);
        await settle();
      },
      { ready, scope: user },
    );

    return null;
  };

  const Screen = ({ user, ready }: { user: string | null; ready: boolean }) => {
    useLayoutEffect(() => {
      queueMicrotask(commit);
    });

    if (user === null) {
      return null;
    }

    return <Consumer user={user} ready={ready} />;
  };

  const show = (user: string | null, ready: boolean) =>
    new Promise<void>((resolve) => {
      commit = resolve;
      root.render(
        <ChimeProvider chime={chime}>
          <Screen user={user} ready={ready} />
        </ChimeProvider>,
      );
    });

  await chime.start();
  await show("ann", true);
  await settle();

  return { chime, mock, handled, show, root };
};

test("a press that arrives right after a render turned readiness off waits in the queue", async () => {
  const { chime, mock, handled, show, root } = await createScreen();

  await show("ann", false);
  mock.press({ type: "message", data: "hello" });
  await settle();

  expect(handled).toEqual([]);
  expect(chime.interactions.get()).toMatchObject([
    { state: "pending", attempts: 0 },
  ]);
  root.unmount();
  chime.dispose();
});

test("a press that arrives right after a render changed the scope is handled once, and not abandoned", async () => {
  const { chime, mock, handled, show, root } = await createScreen();

  await show("bob", true);
  mock.press({ type: "message", data: "hello" });
  await settle();
  await settle();
  await settle();

  expect(handled).toEqual(["bob"]);
  expect(chime.interactions.get()).toEqual([]);
  root.unmount();
  chime.dispose();
});

test("a press that arrives right after the consumer left the screen waits in the queue", async () => {
  const { chime, mock, handled, show, root } = await createScreen();

  await show(null, true);
  mock.press({ type: "message", data: "hello" });
  await settle();

  expect(handled).toEqual([]);
  expect(chime.interactions.get()).toMatchObject([
    { state: "pending", attempts: 0 },
  ]);
  root.unmount();
  chime.dispose();
});
