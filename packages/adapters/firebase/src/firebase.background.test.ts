import { expect, test } from "vitest";
import { z } from "zod";
import { Chime } from "@priemskiyyy/chime";
import type { ExecutionContext } from "@priemskiyyy/chime";

import { fakeFirebase } from "src/fakeFirebase.fixture";
import { firebase } from "src/firebase";

const ENVELOPE = '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}';

test("background callback is installed synchronously and finishes after disposal", async () => {
  const fixture = fakeFirebase();

  const client = new Chime({
    adapter: firebase({ ...fixture, platform: "ios" }),
    schema: { message: z.string() },
  });

  let calls = 0;

  const registration = client.registerBackgroundHandler(() => {
    calls += 1;
  });

  const handler = fixture.sdk.setBackgroundMessageHandler.mock.calls[0]?.[1];

  expect(handler).toBeTypeOf("function");
  await registration;
  await handler?.({
    messageId: "message-1",
    data: {
      chime: '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}',
    },
  });

  expect(calls).toBe(1);
  client.dispose();
  await handler?.({});

  expect(calls).toBe(1);
});

test("a background receipt runs headless without a UI, whatever the foreground context says", async () => {
  const fixture = fakeFirebase();

  const client = new Chime({
    adapter: firebase({ ...fixture, platform: "android" }),
    schema: { message: z.string() },
    execution: {
      get: () => ({ runtime: "application", visibility: "active" }),
      subscribe: () => () => undefined,
    },
  });

  const seen: ExecutionContext[] = [];

  client.events.on("received", ({ execution }) => {
    seen.push(execution);
  });
  await client.registerBackgroundHandler(() => undefined);
  await fixture.sdk.setBackgroundMessageHandler.mock.calls[0]?.[1]({
    messageId: "bg",
    data: { chime: ENVELOPE },
  });

  expect(seen).toEqual([{ runtime: "headless", visibility: "unknown" }]);
  client.dispose();
});
