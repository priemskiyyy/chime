import { Pulse } from "@priemskiyyy/pulse";
import { reactNative } from "@priemskiyyy/pulse/react-native";
import type {
  AppStateLike,
  AppStateStatus,
} from "@priemskiyyy/pulse/react-native";
import { createMockAdapter } from "src/mock/createMockAdapter";
import type { NativeInteraction } from "src/types/NativeInteraction";
import { Chime } from "src/utils/Chime";
import { flushMicrotasks, press } from "src/utils/Chime.fixture";
import { createDeferred } from "src/utils/common/createDeferred";
import { expect, test, vi } from "vitest";
import { z } from "zod";

const schema = {
  message: z.object({ conversation: z.object({ id: z.string() }) }),
};

// As `RCTAppState.mm` and `AppStateModule.kt` of React Native 0.86.3 tell it: Android has no `inactive`, says `background` in `onPause` before the window loses its focus, and `active` in `onResume` before the window has it again.
const createPhone = (platform: "ios" | "android", initial: AppStateStatus) => {
  const listeners = new Set<{
    type: string;
    listener: (status?: AppStateStatus) => void;
  }>();

  let current = initial;

  const sdk: AppStateLike = {
    get currentState() {
      return current;
    },
    isAvailable: true,
    addEventListener: (type, listener) => {
      const entry = { type, listener };

      listeners.add(entry);

      return { remove: () => listeners.delete(entry) };
    },
  };

  const tell = (type: string, status?: AppStateStatus) => {
    for (const entry of [...listeners]) {
      if (entry.type === type) {
        entry.listener(status);
      }
    }
  };

  const change = (status: AppStateStatus) => {
    current = status;
    tell("change", status);
  };

  return {
    pulse: new Pulse({ adapter: reactNative({ appState: sdk, platform }) }),
    change,
    focus: () => tell("focus"),
    blur: () => tell("blur"),
    leave: () => {
      if (platform === "ios") {
        change("inactive");
        change("background");

        return;
      }

      change("background");
      tell("blur");
    },
    enter: () => {
      if (platform === "ios") {
        change("inactive");
        change("active");

        return;
      }

      change("active");
      tell("focus");
    },
  };
};

const createClient = (pulse: Pulse) => {
  const mock = createMockAdapter();
  const read = vi.fn(mock.controls.permission);

  mock.controls.permission = read;

  const client = new Chime({
    adapter: mock.adapter,
    schema,
    execution: pulse.state,
  });

  return { mock, client, read };
};

const second = press({ occurrence: { id: "two", confidence: "native" } });

test("the shade that opens over an app on Android neither ends a handler nor holds the press in it back", async () => {
  const phone = createPhone("android", "active");
  const { mock, client } = createClient(phone.pulse);
  const gate = createDeferred<void>();
  const signals: AbortSignal[] = [];

  phone.pulse.start();
  phone.focus();
  client.interactions.consume(
    async (_interaction, { signal }) => {
      signals.push(signal);
      await gate.promise;
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  phone.blur();

  expect(phone.pulse.state.get()).toEqual({
    phase: "foreground",
    interaction: "unavailable",
  });

  mock.interaction(second);
  gate.resolve();
  await flushMicrotasks();

  expect(signals.map(({ aborted }) => aborted)).toEqual([false, false]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test("a system dialog over an app on iOS neither ends a handler nor holds the next press back", async () => {
  const phone = createPhone("ios", "active");
  const { mock, client } = createClient(phone.pulse);
  const gate = createDeferred<void>();
  const signals: AbortSignal[] = [];

  phone.pulse.start();
  client.interactions.consume(
    async (_interaction, { signal }) => {
      signals.push(signal);
      await gate.promise;
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  phone.change("inactive");
  mock.interaction(second);
  gate.resolve();
  await flushMicrotasks();

  expect(signals.map(({ aborted }) => aborted)).toEqual([false, false]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test.each(["ios", "android"] satisfies ("ios" | "android")[])(
  "a press waits while the app is behind on %s, and runs as soon as it is in front",
  async (platform) => {
    const phone = createPhone(platform, "background");
    const { mock, client } = createClient(phone.pulse);
    const handled: string[] = [];

    phone.pulse.start();
    client.interactions.consume(
      ({ kind }) => {
        handled.push(kind);
      },
      { ready: true },
    );
    await client.start();
    mock.interaction(press());
    await flushMicrotasks();

    expect(handled).toEqual([]);
    expect(client.interactions.get()).toMatchObject([{ state: "pending" }]);

    // Nobody waits for the focus that Android tells after it.
    phone.change("active");
    await flushMicrotasks();

    expect(handled).toEqual(["press"]);
    expect(client.interactions.get()).toEqual([]);
    client.dispose();
  },
);

test("a press before anything is ready is handled once, when the app is in front and the consumer is ready", async () => {
  const phone = createPhone("android", "background");
  const { mock, client } = createClient(phone.pulse);
  const handled: string[] = [];

  await client.start();
  mock.interaction(press());
  phone.pulse.start();

  const registration = client.interactions.consume(
    ({ kind }) => {
      handled.push(kind);
    },
    { ready: false },
  );

  phone.change("active");
  phone.focus();
  await flushMicrotasks();

  expect(handled).toEqual([]);

  registration.update({ ready: true });
  phone.blur();
  phone.focus();
  await flushMicrotasks();

  expect(handled).toEqual(["press"]);
  expect(client.interactions.get()).toEqual([]);
  client.dispose();
});

test.each([
  ["before", true],
  ["after", false],
] satisfies [string, boolean][])(
  "the press that opens an app which a push had started is found when the Pulse starts %s the Chime",
  async (_order, isFirst) => {
    const phone = createPhone("android", "background");
    const { mock, client } = createClient(phone.pulse);
    let waiting: NativeInteraction | null = null;

    // Like React Native Firebase on Android: no listener hears of this press, and there is none to read before the activity is.
    mock.controls.initial = () => Promise.resolve(waiting);

    if (isFirst) {
      phone.pulse.start();
    }

    await client.start();
    await flushMicrotasks();
    phone.pulse.start();
    waiting = press({ provenance: "initial" });
    phone.change("active");
    await flushMicrotasks();

    expect(client.interactions.get()).toMatchObject([{ kind: "press" }]);
    client.dispose();
  },
);

test.each(["ios", "android"] satisfies ("ios" | "android")[])(
  "the permission is read once for each return from behind on %s",
  async (platform) => {
    const phone = createPhone(platform, "active");
    const { client, read } = createClient(phone.pulse);

    phone.pulse.start();
    phone.focus();
    await client.start();
    await flushMicrotasks();
    read.mockClear();

    phone.leave();
    phone.enter();
    await flushMicrotasks();

    expect(read).toHaveBeenCalledTimes(1);
    client.dispose();
  },
);

test("what the person answered in a prompt that another library opened on iOS is read when it closes", async () => {
  const phone = createPhone("ios", "active");
  const { mock, client } = createClient(phone.pulse);

  phone.pulse.start();
  await client.start();
  await flushMicrotasks();

  expect(client.permissions.get()).toMatchObject({
    authorization: "authorized",
  });

  const before = client.permissions.get();

  // The app never goes to the background for it.
  phone.change("inactive");
  mock.controls.permission = async () => ({
    ...before,
    authorization: "denied",
    canAsk: "no",
  });
  phone.change("active");
  await flushMicrotasks();

  expect(client.permissions.get()).toMatchObject({ authorization: "denied" });
  client.dispose();
});

test("a Pulse that never starts holds nothing back", async () => {
  const phone = createPhone("ios", "background");
  const { mock, client } = createClient(phone.pulse);
  const handled: string[] = [];

  client.interactions.consume(
    ({ kind }) => {
      handled.push(kind);
    },
    { ready: true },
  );
  await client.start();
  mock.interaction(press());
  await flushMicrotasks();

  expect(handled).toEqual(["press"]);
  client.dispose();
});
