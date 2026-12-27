import { expect, test } from "vitest";

import type { AdapterFixture } from "src/testing/types/AdapterFixture";
import type { NativeDefinition } from "src/types/NativeDefinition";
import type { Operation } from "src/types/Operation";
import { noop } from "src/utils/common/noop";

/**
 * Runs lifecycle conformance against a fake SDK: construction is cold, every
 * declared operation has a port, and cleanup fences retained native
 * callbacks. It establishes no device behavior.
 *
 * @example
 * ```ts
 * testNotificationAdapter("expo", () => ({
 *   adapter: expo({ sdk: fakeSdk, platform: "ios" }),
 *   emit: () => fakeSdk.emit(),
 *   listeners: () => fakeSdk.listeners.size,
 * }));
 * ```
 */
export const testNotificationAdapter = (
  name: string,
  create: () => AdapterFixture,
): void => {
  test(`${name}: construction is cold and cleanup fences retained native callbacks`, async () => {
    const fixture = create();
    const cleanups: Array<() => void> = [];
    let active = true;
    let calls = 0;

    expect(fixture.listeners()).toBe(0);

    const connection = fixture.adapter.acquire({
      namespace: "conformance",
      owner: fixture.adapter.descriptor.id,
      definitions: new Map<string, NativeDefinition>(),
      now: () => 1000,
      active: () => active,
      cleanup: (cleanup) => {
        cleanups.push(cleanup);
      },
      sink: {
        interaction: () => {
          calls += 1;
        },
        foreground: () => {
          calls += 1;

          return "delegate-original";
        },
        background: async () => {},
        registration: noop,
        error: noop,
      },
    });

    await connection.ready;

    const { ports } = connection;

    const implementations = {
      "permission.read": ports.permissions?.read,
      "permission.request": ports.permissions?.request,
      "settings.open": ports.permissions?.settings,
      "push.register": ports.push?.register,
      "push.refresh": ports.push?.refresh,
      display: ports.display,
      schedule: ports.schedule,
      "displayed.list": ports.displayed?.list,
      "displayed.dismiss": ports.displayed?.dismiss,
      "scheduled.list": ports.scheduled?.list,
      "scheduled.cancel": ports.scheduled?.cancel,
      "badge.read": ports.badge?.read,
      "badge.set": ports.badge?.set,
      background: connection.background,
    } satisfies Record<Operation, object | undefined>;

    const implemented = Object.entries(implementations).flatMap(
      ([operation, implementation]) => {
        if (implementation === undefined) {
          return [];
        }

        return [operation];
      },
    );

    expect([...fixture.adapter.descriptor.operations].sort()).toEqual(
      implemented.sort(),
    );
    fixture.emit();

    expect(calls).toBeGreaterThan(0);

    const accepted = calls;

    active = false;

    for (const cleanup of cleanups.reverse()) {
      cleanup();
    }

    fixture.emit();

    expect(calls).toBe(accepted);
    expect(fixture.listeners()).toBe(0);
  });
};
