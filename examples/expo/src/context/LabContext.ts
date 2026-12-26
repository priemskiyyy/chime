import { createContext } from "react";

import type { Lab } from "src/lab/types/Lab";

/** The lab every component reads Relay's world and the timeline from. */
export const LabContext = createContext<Lab | null>(null);
