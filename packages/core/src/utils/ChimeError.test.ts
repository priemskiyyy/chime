import { expect, test } from "vitest";

import type { ChimeErrorCode } from "src/types/ChimeErrorCode";
import { ChimeError } from "src/utils/ChimeError";
import { ERROR_MESSAGES } from "src/utils/constants/errorMessages";

const codes = Object.keys(ERROR_MESSAGES).filter(
  (code): code is ChimeErrorCode => code in ERROR_MESSAGES,
);

test("every code reads as a sentence followed by its operation", () => {
  expect(codes).toHaveLength(21);

  for (const code of codes) {
    const error = new ChimeError({ code, operation: "display" });

    expect(error.message).toBe(`${ERROR_MESSAGES[code]} (display)`);
    expect(ERROR_MESSAGES[code]).toMatch(/^[A-Z].*[.]$/);
    expect(error.message).not.toContain(code);
  }
});

test("PERMISSION_REQUIRED names no call that only some adapters have", () => {
  const { message } = new ChimeError({
    code: "PERMISSION_REQUIRED",
    operation: "display",
  });

  expect(message).toBe(
    "Notifications are turned off for this app. Ask with permissions.request() while canAsk is yes, or send the person to the system settings. (display)",
  );
  expect(message).not.toContain("openSettings");
});

test("an error is identified by name, code and operation, with a safe default outcome", () => {
  const error = new ChimeError({ code: "TIMEOUT", operation: "native.submit" });

  expect(error).toBeInstanceOf(Error);
  expect(error).toMatchObject({
    name: "ChimeError",
    code: "TIMEOUT",
    operation: "native.submit",
    outcome: "not-started",
  });
  expect(error).not.toHaveProperty("retryability");
  expect(String(error)).toBe(
    "ChimeError: The operation ran past its deadline. (native.submit)",
  );
});

test("an outcome is kept as given", () => {
  const error = new ChimeError({
    code: "OUTCOME_UNKNOWN",
    operation: "badge.set",
    outcome: "unknown",
  });

  expect(error.outcome).toBe("unknown");
});

test("only a configuration error takes a message of its own, and it keeps the operation", () => {
  const error = new ChimeError({
    code: "INVALID_CONFIGURATION",
    operation: "combine",
    message: 'transport "push" does not declare push.register.',
  });

  expect(error.message).toBe(
    'transport "push" does not declare push.register. (combine)',
  );

  // @ts-expect-error Only INVALID_CONFIGURATION may replace its table message.
  const other = new ChimeError({
    code: "NATIVE_REJECTION",
    operation: "display",
    message: "provider text",
  });

  expect(other.message).toBe(
    "The native SDK rejected or failed the operation. (display)",
  );
});

test("an error keeps no cause, so native error text cannot be forwarded", () => {
  const error = new ChimeError({
    code: "NATIVE_REJECTION",
    operation: "start",
  });

  expect("cause" in error).toBe(false);
  expect(error.message).not.toMatch(/secret|token/i);
});
