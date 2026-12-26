import { useState } from "react";

import type { Status } from "src/types/Status";
import { settle } from "src/utils/settle";

/** The receipt of the last action a card ran, and `run` to start one: the operation answers with the words. Chime's calls resolve with results, so a rejection is a bug and is logged. */
export const useReceipt = () => {
  const [receipt, setReceipt] = useState<Status | null>(null);

  const run = (operation: () => Promise<Status>) => {
    settle(operation().then(setReceipt));
  };

  return { receipt, run };
};
