import { expect, test, vi } from "vitest";
import { z } from "zod";

import type { ForegroundDecision } from "src/types/ForegroundDecision";
import type { NativeObservation } from "src/types/NativeObservation";
import type { NotificationOf } from "src/types/NotificationOf";
import { observation } from "src/utils/Chime.fixture";
import { decideForeground } from "src/utils/internal/runtime/decideForeground";

const schema = { message: z.string() };

type Schema = typeof schema;

const notification = (
  expires: { at: number } | null = null,
): NotificationOf<Schema> => ({
  type: "message",
  data: "hello",
  event: { id: "e1" },
  content: {},
  ref: null,
  expires,
  created: null,
  audience: null,
});

const decide = (
  event: NativeObservation,
  options: {
    policy?: () => ForegroundDecision;
    control?: boolean;
    expires?: { at: number } | null;
  } = {},
) => {
  const report = vi.fn();

  const decision = decideForeground<Schema>(
    {
      notification: notification(options.expires),
      event,
      control: options.control ?? true,
    },
    {
      foreground: options.policy,
      execution: { runtime: "application", visibility: "active" },
      now: () => 1_000,
      report,
    },
  );

  return { decision, report };
};

test("a headless sighting decides nothing and the original is delegated", () => {
  const policy = vi.fn((): ForegroundDecision => ({ action: "suppress" }));

  expect(decide(observation(), { policy, control: false }).decision).toEqual({
    resolution: "delegate-original",
    content: undefined,
  });
  expect(policy).not.toHaveBeenCalled();
});

test("the app's own local echo is always permitted, and a provider-managed message is never asked about", () => {
  const policy = vi.fn((): ForegroundDecision => ({ action: "suppress" }));

  const own = observation({
    origin: "local",
    ref: { id: "one", namespace: "n", owner: "o", native: { id: "one" } },
  });

  expect(decide(own, { policy }).decision.resolution).toBe("permit-original");
  expect(
    decide(observation({ presentation: "unknown" }), { policy }).decision
      .resolution,
  ).toBe("delegate-original");
  expect(policy).not.toHaveBeenCalled();
});

test("an expired message is suppressed without asking the policy", () => {
  const policy = vi.fn((): ForegroundDecision => ({ action: "present" }));

  expect(
    decide(observation({ expires: { at: 1_000 } }), { policy }).decision
      .resolution,
  ).toBe("suppress-original");
  expect(
    decide(observation(), { policy, expires: { at: 999 } }).decision.resolution,
  ).toBe("suppress-original");
  expect(policy).not.toHaveBeenCalled();
});

test("each policy answer maps to one resolution, and present carries its content", () => {
  expect(decide(observation()).decision.resolution).toBe("delegate-original");
  expect(
    decide(observation(), { policy: () => ({ action: "suppress" }) }).decision
      .resolution,
  ).toBe("suppress-original");
  expect(
    decide(observation(), {
      policy: () => ({ action: "present", content: { title: "Hi" } }),
    }).decision,
  ).toEqual({ resolution: "permit-original", content: { title: "Hi" } });
});

test("a policy that throws suppresses the original and leaves only a code", () => {
  const thrown = decide(observation(), {
    policy: () => {
      throw new Error("secret");
    },
  });

  expect(thrown.decision.resolution).toBe("suppress-original");
  expect(thrown.report).toHaveBeenCalledExactlyOnceWith(
    "presentation.policy-failed",
  );
});
