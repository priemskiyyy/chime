import { expect, test } from "vitest";
import type { NativeInteraction } from "@priemskiyyy/chime";
import { fakeExpoNotification } from "src/fakeExpo.fixture";
import type { ExpoEvent } from "src/types/ExpoEvent";
import { REPEAT_WINDOW } from "src/utils/constants/repeats";
import { Repeats } from "src/utils/Repeats";

const reply = (text: string): NativeInteraction<ExpoEvent> => ({
  kind: "action",
  action: "reply",
  input: text,
  payload: "envelope",
  content: {},
  native: {
    notification: fakeExpoNotification(),
    actionIdentifier: "reply",
    userText: text,
  },
  ref: null,
  origin: "remote",
  occurrence: { id: "n", confidence: "heuristic" },
  provenance: "live",
  presentation: "provider-controlled",
  expires: null,
});

test("an identical action inside the window is a repeat and one after it is not", () => {
  const repeats = new Repeats();

  expect(repeats.seen(reply("a"), 1000)).toBe(false);
  expect(repeats.seen(reply("a"), 1000 + REPEAT_WINDOW - 1)).toBe(true);
  expect(repeats.seen(reply("a"), 1000 + REPEAT_WINDOW)).toBe(false);
});

test("a clock that steps back beyond the window does not swallow identical actions", () => {
  const repeats = new Repeats();

  expect(repeats.seen(reply("a"), 100_000)).toBe(false);
  expect(repeats.seen(reply("a"), 1000)).toBe(false);
  expect(repeats.seen(reply("a"), 1500)).toBe(true);
});

test("an action older than the window is forgotten whatever else arrived", () => {
  const repeats = new Repeats();

  expect(repeats.seen(reply("a"), 0)).toBe(false);
  expect(repeats.seen(reply("b"), REPEAT_WINDOW * 5)).toBe(false);
  expect(repeats.seen(reply("a"), REPEAT_WINDOW * 5 + 1)).toBe(false);
});
