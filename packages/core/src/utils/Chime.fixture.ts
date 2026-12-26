import type { NativeInteraction } from "src/types/NativeInteraction";
import type { NativeObservation } from "src/types/NativeObservation";
import { noop } from "src/utils/common/noop";

export const observation = (
  options: Partial<NativeObservation> = {},
): NativeObservation => ({
  payload:
    '{"v":1,"type":"message","event":{"id":"event-1"},"data":{"conversation":{"id":"conversation-1"}}}',
  content: { title: "New message" },
  native: {},
  ref: null,
  origin: "remote",
  occurrence: { id: "occurrence-1", confidence: "native" },
  provenance: "live",
  presentation: "provider-controlled",
  expires: null,
  ...options,
});

export const press = (
  options: Partial<NativeObservation> = {},
): NativeInteraction => ({
  ...observation(options),
  kind: "press",
  action: null,
  input: undefined,
});

export const flushMicrotasks = async () => {
  for (let index = 0; index < 20; index += 1) {
    await Promise.resolve();
  }
};

export const createRejectable = <TValue>() => {
  let reject: (error: Error) => void = noop;

  const promise = new Promise<TValue>((_resolve, fail) => {
    reject = fail;
  });

  return { promise, reject };
};
