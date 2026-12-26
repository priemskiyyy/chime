---
description: "The Chime wire protocol: the typed envelope a sender and the app agree on, how to encode it on a server and where each provider carries it, its limits, and what it does not authenticate."
---

# Wire protocol

A push notification crosses a boundary: a backend writes it and the application reads it later, perhaps weeks after the sender was deployed. The envelope is the typed contract across that boundary. Chime validates the payload with the same schema on both sides, so a sender cannot ship a message the application would refuse, and the application never sees one it did not declare.

`@priemskiyyy/chime/protocol` has no SDK, framework or Node dependency, so it runs on a trusted sender and in the application alike.

## The envelope

```json
{
  "v": 1,
  "type": "message",
  "event": { "id": "message-42" },
  "data": { "conversationId": "7" },
  "created": { "at": 1790683200000 },
  "expires": { "at": 1790769600000 },
  "audience": { "account": { "id": "account-3" } }
}
```

| Field      | Meaning                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`        | The format version, always `1`. A larger whole number is read as `unrecognized`, not an error.                                                                                              |
| `type`     | A key of the application's schema.                                                                                                                                                          |
| `event.id` | The sender's business identity for this message. It is not an interaction id: a press has its own, and the same event can be pressed twice.                                                 |
| `data`     | The payload, validated by the schema entry for `type`.                                                                                                                                      |
| `created`  | Optional `{ at }`, epoch milliseconds.                                                                                                                                                      |
| `expires`  | Optional `{ at }`, epoch milliseconds. An expired notification is suppressed in the foreground, and an expired interaction, background push or background action is refused with `EXPIRED`. |
| `audience` | Optional `{ account?: { id }, user?: { id } }`. A hint to the application, not an access check.                                                                                             |

`expires` is compared with the device's clock, not the sender's. A device whose clock is ahead treats a notification as expired too early, and one whose clock is behind keeps it past its time, so leave slack in the value and enforce a deadline that matters on your backend. Whether a changed device clock behaves this way was not run on a device, see [the device checklist](verification.md#the-device-checklist).

Display text is not part of the envelope. A title and a body travel in the provider's own notification fields, and `data` carries only what the application needs to act. A data-only message has no such fields: the application chooses the text when it presents the message, see [show a data-only push](recipes.md#show-a-data-only-push).

## Encode on the sender

```ts
import { encodeEnvelope, notification } from "@priemskiyyy/chime/protocol";
import { z } from "zod";

export const schema = {
  message: notification({
    schema: z.object({ conversationId: z.string() }),
  }),
};

const encoded = encodeEnvelope(schema, {
  type: "message",
  event: { id: "message-42" },
  data: { conversationId: "7" },
  expires: { at: Date.now() + 3_600_000 },
  audience: { account: { id: "account-3" } },
});

if (encoded.status === "invalid") {
  throw encoded.error;
}

export const payload = { data: { chime: encoded.value } };
```

`encodeEnvelope(schema, request)` answers `{ status: "encoded", value, envelope }` or `{ status: "invalid", error }`. `value` is a **string** of JSON, and that string goes in the provider's custom data under the key `chime`:

| Provider                            | Where the string goes                                                 |
| ----------------------------------- | --------------------------------------------------------------------- |
| Firebase Cloud Messaging            | `data.chime` of the message                                           |
| Expo adapter, Expo push service     | `data.chime` of the message                                           |
| Expo adapter, raw APNs on iOS       | `chime` at the payload root, beside `aps`; also accepted under `body` |
| Expo adapter, raw FCM on Android    | `data.chime` of the message                                           |
| OneSignal                           | the additional data under `chime` (`additionalData.chime` in the SDK) |
| A local notification Chime displays | `data.chime`, written by `display` for you                            |

A string, because an FCM `data` map holds strings only. The adapters read exactly this key and nothing else: a message without a string at `chime` is not a Chime notification and is reported as `unrecognized`.

The Expo adapter looks in the places `expo-notifications` exposes, in this order, and takes the first string it finds at `chime`: the notification's `content.data`, then on iOS the push's raw `payload` (the root, then a `body` object), then on Android the push's FCM `data` map. The reason is on iOS: Expo builds `content.data` of a remote push from the payload's `body` key alone, which is where the Expo push service puts the message's `data`, so a raw APNs `chime` at the root is never in `content.data`. A local notification is read from `content.data` only. These shapes come from reading the iOS and Android sources and the type declarations of `expo-notifications` 57.0.21. Both iOS shapes were found on an iOS simulator with `xcrun simctl push`, which is not APNs. The Android shape and a physical device were not run, see [the iOS run](verification.md#run-on-an-ios-simulator).

The request is typed from the schema. `type` is closed by its keys, `data` must match that entry's **input** and a transformed output, such as a `Date` that the validator builds, is not a valid wire value. The wire carries JSON, and the validator's output is what the application receives.

## Decode

The runtime decodes every message you receive, so application code seldom calls this. It is exported for a headless consumer and for tests:

```ts
import { decodeEnvelope } from "@priemskiyyy/chime/protocol";

const decoded = decodeEnvelope(
  schema,
  '{"v":1,"type":"message","event":{"id":"message-42"},"data":{"conversationId":"7"}}',
);

if (decoded.status === "valid" && decoded.notification.type === "message") {
  decoded.notification.data.conversationId;
}
```

| `status`       | Meaning                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `valid`        | `notification` is typed by the schema, with the validator's output as `data`. `envelope` is the checked wire value.                     |
| `unrecognized` | `reason` is `missing-envelope`, `unknown-type` or `unsupported-version`. The message is not an error and never reaches a typed handler. |
| `invalid`      | `error` is a `ChimeError`: not JSON, over a limit, a malformed field, or a payload the schema refuses.                                  |

In the application the same three results become events: `received`, `unrecognized` and `invalid`.

## Limits and shapes

`decodeEnvelope` and `encodeEnvelope` enforce fixed limits:

| Limit        | Value | Measures                                               |
| ------------ | ----- | ------------------------------------------------------ |
| `bytes`      | 4,096 | The encoded envelope, in UTF-8 bytes                   |
| `depth`      | 20    | Nesting of the JSON tree                               |
| `entries`    | 1,024 | Keys and elements in the whole tree                    |
| `identifier` | 256   | `type`, `event.id` and the audience ids, in characters |

Chime copies the JSON before it validates it and refuses what JSON cannot be: a non-finite number, a cycle, a sparse array, an accessor, a symbol key, an `undefined` member or an object with another prototype. Extra envelope fields are dropped, and the application's own `data` keys are kept as they are. Validation is synchronous; a validator that returns a promise is refused with `ASYNC_VALIDATION_UNSUPPORTED`, and its rejection is observed so it does not surface as an unhandled one.

The byte limit is about the envelope. A provider has its own total payload budget, and the envelope shares it with everything else in the message.

## What the envelope is not

It is not authentication. The message arrives over the provider's channel, and anything that can send to a device token can send any envelope that validates. Send from a trusted backend, authorize account and resource access again in the application before an effect, and treat `audience` as a hint. For an irreversible action, enforce uniqueness on the backend, keyed by `event.id`. Native occurrence ids, heuristic correlation of repeats and the in-memory queue cannot establish exactly-once behavior across devices or providers.
