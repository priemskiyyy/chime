import { expect, test } from "vitest";

import type { AdapterConnection } from "src/types/AdapterConnection";
import type { AdapterDescriptor } from "src/types/AdapterDescriptor";
import type { AdapterSink } from "src/types/AdapterSink";
import { noop } from "src/utils/common/noop";
import { createNotificationAdapter } from "src/utils/createNotificationAdapter";
import { ConnectionOwner } from "src/utils/internal/runtime/ConnectionOwner";

const sink: AdapterSink = {
  interaction: noop,
  foreground: () => "delegate-original",
  background: () => Promise.resolve(),
  registration: noop,
  error: noop,
};

const create = ({
  operations = [],
  connection = { ports: {}, ready: Promise.resolve() },
  onAcquire = noop,
  onCleanup = noop,
  resources = [],
}: {
  operations?: AdapterDescriptor["operations"];
  connection?: AdapterConnection;
  onAcquire?: () => void;
  onCleanup?: () => void;
  resources?: AdapterDescriptor["resources"];
}) => {
  const log: string[] = [];
  const reported: string[] = [];

  const adapter = createNotificationAdapter({
    native: {},
    descriptor: {
      id: "owned",
      operations,
      resources,
      actions: { foreground: true, background: true, text: false },
    },
    acquire: (context) => {
      log.push("acquire");
      context.cleanup(() => {
        log.push("cleanup");
        onCleanup();
      });
      onAcquire();

      return connection;
    },
  });

  const owner = new ConnectionOwner({
    adapter,
    namespace: "app",
    definitions: new Map(),
    now: () => 0,
    sink: () => sink,
    onNativeError: null,
    report: (code) => {
      reported.push(code);
    },
  });

  return { owner, log, reported: () => reported };
};

test("opening is idempotent, and closing releases the connection exactly once", async () => {
  const { owner, log } = create({});

  expect(owner.opened).toBe(false);
  expect(owner.connection()).toBeUndefined();
  await owner.ready();

  owner.open();
  owner.open();

  expect(owner.opened).toBe(true);
  expect(owner.connection()).toBeDefined();
  expect(log).toEqual(["acquire"]);

  owner.close();
  owner.close();

  expect(owner.opened).toBe(false);
  expect(owner.connection()).toBeUndefined();
  expect(log).toEqual(["acquire", "cleanup"]);
  await owner.ready();
});

test("an adapter that throws while attaching is closed and its error is rethrown", () => {
  const key = {};

  const { owner, log } = create({
    resources: [{ key, name: "notifications" }],
    onAcquire: () => {
      throw new Error("attach failed");
    },
  });

  expect(() => owner.open()).toThrow("attach failed");
  expect(owner.opened).toBe(false);
  expect(log).toEqual(["acquire", "cleanup"]);
});

test("a connection that was closed while the adapter was attaching is not kept", () => {
  let close: () => void = noop;

  const { owner } = create({
    onAcquire: () => {
      close();
    },
  });

  close = owner.close;
  owner.open();

  expect(owner.connection()).toBeUndefined();
});

test("a readiness that rejects is reported without escaping", async () => {
  const { owner, reported } = create({
    connection: { ports: {}, ready: Promise.reject(new Error("secret")) },
  });

  owner.open();
  await new Promise((resolve) => setTimeout(resolve, 0));

  expect(reported()).toEqual(["adapter.ready-failed"]);
});

test("a cleanup that throws is reported as a cleanup failure", () => {
  const { owner, reported } = create({
    onCleanup: () => {
      throw new Error("secret");
    },
  });

  owner.open();
  owner.close();

  expect(reported()).toEqual(["adapter.cleanup-failed"]);
});

test("background work needs an open connection, a declaration and an implementation", async () => {
  let started = 0;

  const background = () => {
    started += 1;

    return Promise.resolve();
  };

  const unopened = create({ operations: ["background"] });

  await unopened.owner.background();

  const undeclared = create({
    connection: { ports: {}, ready: Promise.resolve(), background },
  });

  undeclared.owner.open();
  await undeclared.owner.background();

  expect(started).toBe(0);

  const declared = create({
    operations: ["background"],
    connection: { ports: {}, ready: Promise.resolve(), background },
  });

  declared.owner.open();
  await declared.owner.background();

  expect(started).toBe(1);

  const missing = create({ operations: ["background"] });

  missing.owner.open();

  await expect(missing.owner.background()).rejects.toThrow(
    expect.objectContaining({
      code: "INVALID_CONFIGURATION",
      operation: "background.implementation",
    }),
  );
});
