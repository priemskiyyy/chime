import { expect, test } from "vitest";
import { z } from "zod";

import { createMockAdapter } from "src/mock/createMockAdapter";
import type { MockAdapter } from "src/types/MockAdapter";
import type { RegistrationState } from "src/types/RegistrationState";
import { Chime } from "src/utils/Chime";
import { ChimeError } from "src/utils/ChimeError";
import { flushMicrotasks, observation, press } from "src/utils/Chime.fixture";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

const rotated: RegistrationState<{
  provider: "mock";
  kind: "mock-token";
  value: string;
}> = {
  endpoints: [{ provider: "mock", kind: "mock-token", value: "late-secret" }],
  freshness: "current",
  subscription: "opted-in",
};

const listen = (client: Chime<typeof schema, MockAdapter["adapter"]>) => {
  const heard: string[] = [];

  client.events.on("received", () => {
    heard.push("received");
  });
  client.events.on("interaction", () => {
    heard.push("interaction");
  });
  client.events.on("error", () => {
    heard.push("error");
  });
  client.events.on("registrationChanged", () => {
    heard.push("registrationChanged");
  });

  return heard;
};

test("every callback that arrives after disposal is dropped, and a foreground one is suppressed", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const heard = listen(client);
  const background: string[] = [];

  await client.registerBackgroundHandler((event) => {
    background.push(event.kind);
  });
  await client.start();

  const [sink] = mock.raw.sinks;

  if (sink === undefined) {
    throw new Error("The runtime never acquired the adapter.");
  }

  client.dispose();

  sink.interaction(press());
  sink.registration(rotated);
  sink.error(new ChimeError({ code: "NATIVE_REJECTION", operation: "late" }));
  await sink.background(observation());
  await flushMicrotasks();

  expect(sink.foreground(observation())).toBe("suppress-original");
  expect(heard).toEqual([]);
  expect(background).toEqual([]);
  expect(client.push.get().endpoints).toEqual([]);
  expect(client.interactions.get()).toEqual([]);
});

test("a superseded generation can no longer reach the runtime, while the current one can", async () => {
  const mock = createMockAdapter();
  const client = new Chime({ adapter: mock.adapter, schema });
  const heard = listen(client);

  mock.controls.ready = () => Promise.reject(new Error("secret"));

  expect((await client.start()).status).toBe("failed");

  mock.controls.ready = () => Promise.resolve();

  expect((await client.start()).status).toBe("active");

  const [stale, current] = mock.raw.sinks;

  if (stale === undefined || current === undefined) {
    throw new Error("Both generations should have acquired the adapter.");
  }

  stale.interaction(press());
  stale.registration(rotated);
  stale.error(new ChimeError({ code: "NATIVE_REJECTION", operation: "late" }));
  await stale.background(observation());

  expect(stale.foreground(observation())).toBe("suppress-original");
  expect(heard).toEqual([]);
  expect(client.push.get().endpoints).toEqual([]);

  current.error(new ChimeError({ code: "NATIVE_REJECTION", operation: "now" }));
  current.registration(rotated);

  expect(heard).toEqual(["error", "registrationChanged"]);
  expect(client.push.get().endpoints[0]?.value).toBe("late-secret");
  client.dispose();
});
