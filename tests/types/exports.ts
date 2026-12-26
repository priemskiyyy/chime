import { appState, Chime, ChimeError, combine } from "@priemskiyyy/chime";
import type {
  AppStateLike,
  ChimeErrorOptions,
  ChimeOptions,
  CombineOptions,
  ExecutionContext,
  ForegroundContext,
  ForegroundDecision,
  NativeObservation,
  NotificationAdapter,
} from "@priemskiyyy/chime";
import { createMockAdapter } from "@priemskiyyy/chime/mock";
import { AppState } from "react-native";
import { expectTypeOf } from "vitest";

import { schema } from "tests/types/schema";

// The shapes a user writes by hand are all importable from the package root.
export const sdk: AppStateLike = AppState;
export const execution = appState({ sdk });

const transport = createMockAdapter().adapter;
const presenter = createMockAdapter().adapter;

export const pair: CombineOptions<typeof transport, typeof presenter> = {
  transport,
  presenter,
};
export const adapter = combine(pair);

const failure: ChimeErrorOptions = { code: "DISPOSED", operation: "display" };

export const error = new ChimeError(failure);

export const invalid: ChimeErrorOptions = {
  code: "INVALID_CONFIGURATION",
  operation: "Chime",
  message: "The namespace is empty.",
};

// @ts-expect-error -- only INVALID_CONFIGURATION takes a message of its own.
export const refused: ChimeErrorOptions = { ...failure, message: "provider" };

const decide = (context: ForegroundContext): ForegroundDecision => {
  if (context.presentation === "provider-controlled") {
    return { action: "delegate" };
  }

  return { action: "present" };
};

export const chime = new Chime({
  adapter,
  schema,
  foreground: (_notification, context) => decide(context),
});

expectTypeOf<ForegroundContext>().toEqualTypeOf<{
  execution: ExecutionContext;
  presentation: NativeObservation["presentation"];
}>();

// The policy's second argument is the exported type, not an inline literal.
expectTypeOf<
  Parameters<
    NonNullable<ChimeOptions<typeof schema, NotificationAdapter>["foreground"]>
  >[1]
>().toEqualTypeOf<ForegroundContext>();
