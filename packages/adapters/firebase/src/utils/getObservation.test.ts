import { expect, test } from "vitest";

import { getObservation } from "src/utils/getObservation";

const ENVELOPE = '{"v":1,"type":"message","event":{"id":"e1"},"data":"hello"}';

test("a data-only message belongs to the application, and its envelope is the chime data string", () => {
  const message = { messageId: "m1", data: { chime: ENVELOPE, other: "kept" } };

  expect(getObservation(message, "live")).toEqual({
    payload: ENVELOPE,
    content: {},
    native: message,
    ref: null,
    origin: "remote",
    occurrence: { id: "m1", confidence: "native" },
    provenance: "live",
    presentation: "application-controlled",
    expires: null,
  });
  expect(getObservation(message, "live").native).toBe(message);
});

test("a message with a notification payload is shown by the provider, which Chime cannot control", () => {
  const observation = getObservation(
    {
      messageId: "m2",
      data: { chime: ENVELOPE },
      notification: { title: "Hello", body: "World", ios: { subtitle: "Sub" } },
    },
    "initial",
  );

  expect(observation).toMatchObject({
    content: { title: "Hello", body: "World" },
    presentation: "provider-managed-uncontrolled",
    provenance: "initial",
  });
});

test("only the text the notification carries becomes content", () => {
  expect(
    getObservation({ notification: { title: "Only" } }, "live").content,
  ).toEqual({ title: "Only" });
  expect(
    getObservation({ notification: { body: "Only" } }, "live").content,
  ).toEqual({ body: "Only" });
});

test("a notification payload without text is still the provider's, because iOS also builds one for a badge or sound", () => {
  const observation = getObservation(
    { data: { chime: ENVELOPE }, notification: { ios: { badge: "1" } } },
    "live",
  );

  expect(observation.content).toEqual({});
  expect(observation.presentation).toBe("provider-managed-uncontrolled");
});

test("a message without an id has no occurrence, and a message without chime data has no envelope", () => {
  expect(getObservation({}, "live")).toMatchObject({
    payload: undefined,
    occurrence: null,
  });
  expect(
    getObservation({ data: { other: "x" } }, "live").payload,
  ).toBeUndefined();
});

test("chime data that is not a string is not an envelope", () => {
  expect(
    getObservation({ data: { chime: { v: 1 } } }, "live").payload,
  ).toBeUndefined();
});
