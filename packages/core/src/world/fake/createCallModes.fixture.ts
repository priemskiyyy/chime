import { createDeferred } from "src/utils/common/createDeferred";
import type { CallKind } from "src/world/types/CallKind";
import type { CallMode } from "src/world/types/CallMode";
import type { HeldCall } from "src/world/types/HeldCall";
import type { PerformCall } from "src/world/types/PerformCall";
import type { SdkCall } from "src/world/types/SdkCall";

const pickHeld = (entries: HeldCall[], which: "first" | "last" | "all") => {
  if (which === "all") {
    return entries;
  }

  if (which === "first") {
    return entries.slice(0, 1);
  }

  return entries.slice(-1);
};

export const createCallModes = ({ next }: { next: () => number }) => {
  const modes: Record<CallKind, CallMode> = {
    ready: "ok",
    initial: "ok",
    "permission-read": "ok",
    "permission-request": "ok",
    push: "ok",
    "badge-read": "ok",
    "badge-set": "ok",
    display: "ok",
    schedule: "ok",
    handler: "ok",
  };

  const held: HeldCall[] = [];

  const finish = <TValue>(call: SdkCall, value: TValue) => {
    call.delivered = next();
    call.outcome = "ok";

    return value;
  };

  // A held read samples the world when it is invoked; a held write or prompt acts when it is released.
  const perform: PerformCall = (call, kind, when, run) => {
    const mode = kind === null ? "ok" : modes[kind];

    call.mode = mode;

    if (mode === "reject") {
      call.sampled = next();
      call.delivered = next();
      call.outcome = "rejected";

      return Promise.reject(new Error(`${call.op} failed`));
    }

    if (mode === "ok" || kind === null) {
      return run().then((value) => finish(call, value));
    }

    const early = when === "invoke" ? run() : null;
    const gate = createDeferred<void>();

    held.push({ kind, release: () => gate.resolve() });

    return gate.promise
      .then(() => early ?? run())
      .then((value) => finish(call, value));
  };

  const hold = (kind: CallKind): Promise<void> => {
    const mode = modes[kind];

    if (mode === "reject") {
      return Promise.reject(new Error(`${kind} failed`));
    }

    if (mode === "ok") {
      return Promise.resolve();
    }

    const gate = createDeferred<void>();

    held.push({ kind, release: () => gate.resolve() });

    return gate.promise;
  };

  const release = (
    target: CallKind | "all",
    which: "first" | "last" | "all",
  ) => {
    const entries = held.filter(
      (entry) => target === "all" || entry.kind === target,
    );

    for (const entry of pickHeld(entries, which)) {
      held.splice(held.indexOf(entry), 1);
      entry.release();
    }
  };

  const releaseAll = () => {
    for (const entry of held.splice(0)) {
      entry.release();
    }
  };

  const setMode = (kind: CallKind, mode: CallMode) => {
    modes[kind] = mode;
  };

  const outstanding = (kinds: CallKind[]) =>
    held.filter(({ kind }) => kinds.includes(kind)).length;

  const isPrompting = () =>
    held.some(({ kind }) => kind === "permission-request");

  return {
    perform,
    hold,
    release,
    releaseAll,
    setMode,
    outstanding,
    isPrompting,
  };
};
