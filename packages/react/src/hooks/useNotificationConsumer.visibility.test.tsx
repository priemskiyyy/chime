import { Chime } from "@priemskiyyy/chime";
import type {
  NotificationAdapter,
  NotificationSchema,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import {
  Activity,
  StrictMode,
  Suspense,
  use,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { ChimeProvider } from "src/context/ChimeProvider";
import { useNotificationConsumer } from "src/hooks/useNotificationConsumer";
import { useNotificationInteractions } from "src/hooks/useNotificationInteractions";
import { expect, test, vi } from "vitest";
import { z } from "zod";

const schema = { message: z.string() };

const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));

// Rendered as an application is, without `act`, which would run every effect at once.
const createScreen = async () => {
  const mock = createMockAdapter({ schema });

  const chime = new Chime<NotificationSchema, NotificationAdapter>({
    adapter: mock.adapter,
    schema,
  });

  const errors: unknown[] = [];
  const handled: string[] = [];
  const stopped: string[] = [];

  const root = createRoot(document.createElement("div"), {
    onUncaughtError: (error) => {
      errors.push(error);
    },
  });

  const Consumer = ({
    name,
    ready = true,
    scope = null,
    takes = 60,
    onPress,
  }: {
    name: string;
    ready?: boolean;
    scope?: string | null;
    takes?: number;
    onPress?: () => void;
  }) => {
    useNotificationConsumer(
      async (_interaction, { signal }) => {
        handled.push(name);
        onPress?.();
        await wait(takes);

        if (signal.aborted) {
          stopped.push(name);
        }
      },
      { ready, scope },
    );

    return null;
  };

  const show = async (children: ReactNode) => {
    root.render(<ChimeProvider chime={chime}>{children}</ChimeProvider>);
    await wait();
  };

  const press = () => mock.press({ type: "message", data: "hello" });

  await chime.start();

  return { chime, errors, handled, stopped, Consumer, show, press, root };
};

const createLoading = () => {
  let finish = () => {};

  const loading = new Promise<void>((resolve) => {
    finish = resolve;
  });

  const Loaded = () => {
    use(loading);

    return null;
  };

  return { finish: () => finish(), Loaded };
};

test("a handler that opens a screen which still loads runs to its end, although Suspense hides the consumer", async () => {
  const { chime, handled, stopped, Consumer, show, press, root } =
    await createScreen();

  const { finish, Loaded } = createLoading();

  const App = () => {
    const [isOpen, setIsOpen] = useState(false);

    return (
      <Suspense>
        <Consumer name="app" onPress={() => setIsOpen(true)} />
        {isOpen ? <Loaded /> : null}
      </Suspense>
    );
  };

  await show(<App />);
  press();
  await wait(100);

  expect(handled).toEqual(["app"]);
  expect(stopped).toEqual([]);
  expect(chime.interactions.get()).toEqual([]);

  // It is hidden and still there, and the next press does not wait for the screen.
  press();
  await wait(100);
  finish();
  await wait();
  press();
  await wait(100);

  expect(handled).toEqual(["app", "app", "app"]);
  expect(stopped).toEqual([]);
  root.unmount();
  chime.dispose();
});

test("a screen that has loaded before its handler ends does not abandon the handler either", async () => {
  const { chime, handled, stopped, Consumer, show, press, root } =
    await createScreen();

  const { finish, Loaded } = createLoading();

  const App = () => {
    const [isOpen, setIsOpen] = useState(false);

    return (
      <Suspense>
        <Consumer name="app" takes={600} onPress={() => setIsOpen(true)} />
        {isOpen ? <Loaded /> : null}
      </Suspense>
    );
  };

  await show(<App />);
  press();
  await wait();
  finish();
  // React shows a fallback for about 300 ms at least, and only then the screen.
  await wait(700);

  expect(handled).toEqual(["app"]);
  expect(stopped).toEqual([]);
  expect(chime.interactions.get()).toEqual([]);
  root.unmount();
  chime.dispose();
});

test("in Strict Mode a screen that has loaded does not abandon the handler either", async () => {
  const { chime, handled, stopped, Consumer, show, press, root } =
    await createScreen();

  const { finish, Loaded } = createLoading();

  const App = () => {
    const [isOpen, setIsOpen] = useState(false);

    return (
      <Suspense>
        <Consumer name="app" takes={600} onPress={() => setIsOpen(true)} />
        {isOpen ? <Loaded /> : null}
      </Suspense>
    );
  };

  await show(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  press();
  await wait();
  finish();
  await wait(700);

  expect(handled).toEqual(["app"]);
  expect(stopped).toEqual([]);
  expect(chime.interactions.get()).toEqual([]);
  root.unmount();
  chime.dispose();
});

test("a press that waited is not begun by a screen that an Activity hides in the flush that mounts it", async () => {
  const { chime, handled, Consumer, show, press, root } = await createScreen();

  const Tab = () => {
    const [mode, setMode] = useState<"visible" | "hidden">("visible");

    useEffect(() => {
      flushSync(() => setMode("hidden"));
    }, []);

    return (
      <Activity mode={mode}>
        <Consumer name="tab" />
      </Activity>
    );
  };

  press();
  await show(<Tab />);
  await wait(100);

  expect(handled).toEqual([]);
  expect(chime.interactions.get()).toMatchObject([
    { state: "pending", attempts: 0 },
  ]);
  root.unmount();
  chime.dispose();
});

test("a screen that an Activity hides gives its consumer back, and takes it again when it is shown", async () => {
  const { chime, errors, handled, Consumer, show, press, root } =
    await createScreen();

  const tabs = (shown: string) =>
    ["chats", "calls"].map((name) => (
      <Activity key={name} mode={name === shown ? "visible" : "hidden"}>
        <Consumer name={name} />
      </Activity>
    ));

  // The second one starts hidden, and would be a conflict if it registered.
  await show(tabs("chats"));
  press();
  await wait(100);
  await show(tabs("calls"));
  press();
  await wait(100);
  await show(tabs("chats"));
  press();
  await wait(100);

  expect(handled).toEqual(["chats", "calls", "chats"]);
  expect(errors).toEqual([]);

  await show(tabs("none"));
  press();
  await wait();

  expect(chime.interactions.get()).toMatchObject([
    { state: "pending", attempts: 0 },
  ]);
  root.unmount();
  chime.dispose();
});

test("a key that replaces the consumer in one commit is no conflict, also in Strict Mode", async () => {
  const { chime, errors, handled, Consumer, show, press, root } =
    await createScreen();

  for (const name of ["one", "two", "three"]) {
    await show(
      <StrictMode>
        <Consumer key={name} name={name} />
      </StrictMode>,
    );
    press();
    await wait(100);
  }

  expect(handled).toEqual(["one", "two", "three"]);
  expect(errors).toEqual([]);
  expect(chime.interactions.get()).toEqual([]);
  root.unmount();
  chime.dispose();
});

test("a consumer that leaves in the middle of a handler abandons it", async () => {
  const { chime, stopped, Consumer, show, press, root } = await createScreen();

  await show(<Consumer name="app" />);
  press();
  await show(null);

  expect(chime.interactions.get()).toMatchObject([
    { state: "uncertain", attempts: 1 },
  ]);
  await wait(100);

  expect(stopped).toEqual(["app"]);
  root.unmount();
  chime.dispose();
});

test("a consumer that leaves beside a screen that shows the queue updates that screen without a complaint of React", async () => {
  const complain = vi.spyOn(console, "error").mockImplementation(() => {});
  const { chime, Consumer, show, press, root } = await createScreen();
  const seen: string[][] = [];

  const Queue = () => {
    seen.push(useNotificationInteractions().map(({ state }) => state));

    return null;
  };

  await show([<Queue key="queue" />, <Consumer key="app" name="app" />]);
  press();
  await wait();
  await show([<Queue key="queue" />]);

  expect(seen.at(-1)).toEqual(["uncertain"]);
  expect(complain).not.toHaveBeenCalled();
  root.unmount();
  chime.dispose();
});

test("a waiting press whose handler removes the consumer at once leaves the place free", async () => {
  const { chime, errors, handled, Consumer, show, press, root } =
    await createScreen();

  press();
  await show(
    <Consumer
      name="first"
      onPress={() => flushSync(() => root.render(null))}
    />,
  );
  await show(<Consumer name="second" />);
  press();
  await wait(100);

  expect(handled).toEqual(["first", "second"]);
  expect(errors).toEqual([]);
  root.unmount();
  chime.dispose();
});
