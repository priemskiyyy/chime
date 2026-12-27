import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { createNotifications } from "src/createNotifications";
import { schema } from "src/schema";
import { expect, test } from "vitest";

test("a tap opens its conversation", async () => {
  const mock = createMockAdapter({ schema });
  const opened: string[] = [];

  const notifications = createNotifications({
    adapter: mock.adapter,
    session: { get: () => ({ id: "ann" }), subscribe: () => () => {} },
    screens: {
      isMounted: () => true,
      subscribe: () => () => {},
      openConversation: (id) => {
        opened.push(id);
      },
    },
    api: { loadConversation: async () => {}, bindDevice: async () => {} },
  });

  await new Promise((resolve) => setTimeout(resolve, 5));
  mock.press({ type: "message", data: { conversationId: "1" } });
  await new Promise((resolve) => setTimeout(resolve, 5));

  expect(opened).toEqual(["1"]);
  notifications.dispose();
});
