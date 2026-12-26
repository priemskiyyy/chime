import { createContext } from "react";

import type { RegisteredChime } from "src/types/Register";

export const ChimeContext = createContext<RegisteredChime | undefined>(
  undefined,
);
