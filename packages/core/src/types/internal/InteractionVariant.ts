import type { JsonValue } from "src/types/JsonValue";

export type InteractionVariant =
  | {
      kind: "press" | "dismiss";
      action: null;
      input: undefined;
      execution: "foreground";
    }
  | {
      kind: "action";
      action: string;
      input: JsonValue | object | undefined;
      execution: "foreground" | "background";
    };
