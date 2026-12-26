import { ChimeProvider } from "@priemskiyyy/chime-react";
import type React from "react";

import { Shell } from "src/components/Shell/Shell";
import { LabContext } from "src/context/LabContext";
import type { Lab } from "src/lab/types/Lab";

type ApplicationProps = { lab: Lab };

export const Application: React.FunctionComponent<ApplicationProps> = ({
  lab,
}) => (
  <LabContext.Provider value={lab}>
    <ChimeProvider chime={lab.chime}>
      <Shell />
    </ChimeProvider>
  </LabContext.Provider>
);
