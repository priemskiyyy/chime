import type { JsonValue } from "src/types/JsonValue";

// Without a reviver, the built-in parser only produces JSON values; copyJson checks numeric and structural bounds.
export const parseJson: (text: string) => JsonValue = JSON.parse;
