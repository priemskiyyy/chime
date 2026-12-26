import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import * as api from "src/index";
import * as mock from "src/mock";
import * as protocol from "src/protocol";
import * as testing from "src/testing";

const getTypeExports = (entry: string) =>
  Array.from(
    readFileSync(new URL(entry, import.meta.url), "utf8").matchAll(
      /^export type \{ (\w+) \}/gm,
    ),
    ([, name]) => name,
  );

test("the package exposes the runtime, its error and the helpers, and no internals", () => {
  expect(Object.keys(api).sort()).toEqual([
    "Chime",
    "ChimeError",
    "appState",
    "combine",
    "createNotificationAdapter",
    "decodeNotificationRef",
    "notification",
    "readPlatform",
  ]);
});

test("the mock subpath exposes the scriptable fake SDK", () => {
  expect(Object.keys(mock)).toEqual(["createMockAdapter"]);
});

test("the testing subpath exposes the conformance suite", () => {
  expect(Object.keys(testing)).toEqual(["testNotificationAdapter"]);
});

test("the protocol subpath exposes the wire contract and nothing of the runtime", () => {
  expect(Object.keys(protocol).sort()).toEqual([
    "decodeEnvelope",
    "encodeEnvelope",
    "notification",
  ]);
});

test("the public types are exactly these, so a new one is always deliberate", () => {
  expect(getTypeExports("index.ts")).toEqual([
    "AdapterConnection",
    "AdapterContext",
    "AdapterDescriptor",
    "AdapterOptions",
    "AdapterSink",
    "AppStateLike",
    "BackgroundContext",
    "BackgroundEvent",
    "BadgeResult",
    "BadgeSnapshot",
    "ChimeErrorCode",
    "ChimeErrorOptions",
    "ChimeEvents",
    "ChimeOptions",
    "CombineOptions",
    "ConsumerOptions",
    "ConsumerRegistration",
    "DiagnosticCode",
    "DiagnosticEvent",
    "EndpointOf",
    "EnvelopeRequest",
    "ExecutionContext",
    "Failure",
    "ForegroundContext",
    "ForegroundDecision",
    "ForegroundInteractionOf",
    "ForegroundResolution",
    "HandlingContext",
    "InputOf",
    "InteractionOf",
    "InteractionSummary",
    "JsonValue",
    "LocalNotificationRequest",
    "NativeAction",
    "NativeDefinition",
    "NativeDefinitions",
    "NativeEventOf",
    "NativeInteraction",
    "NativeNotificationRequest",
    "NativeObservation",
    "NativePorts",
    "NativeResult",
    "NativeSnapshot",
    "NotificationAction",
    "NotificationAdapter",
    "NotificationContent",
    "NotificationDefinition",
    "NotificationOf",
    "NotificationRef",
    "NotificationSchema",
    "ObservableValue",
    "Operation",
    "OperationOptions",
    "OutputOf",
    "PermissionOptions",
    "PermissionSnapshot",
    "PermissionState",
    "PlatformOS",
    "PushEndpoint",
    "PushSnapshot",
    "RegistrationState",
    "RuntimeStatus",
    "StandardSchema",
    "StartupReport",
    "SubmissionResult",
  ]);
  expect(getTypeExports("protocol.ts")).toEqual([
    "DecodeResult",
    "EncodeResult",
    "EnvelopeRequest",
    "InputOf",
    "JsonValue",
    "NotificationOf",
    "NotificationSchema",
    "OutputOf",
    "StandardSchema",
    "WireEnvelope",
  ]);
  expect(getTypeExports("mock.ts")).toEqual([
    "MockAction",
    "MockAdapter",
    "MockDelivery",
    "MockEndpoint",
  ]);
  expect(getTypeExports("testing.ts")).toEqual(["AdapterFixture"]);
});
