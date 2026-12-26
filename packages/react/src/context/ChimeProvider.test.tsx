import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { ChimeProvider } from "src/context/ChimeProvider";

const MESSAGE =
  'Register your Chime first: declare module "@priemskiyyy/chime-react" { interface Register { chime: typeof chime } }';

test("the registration message that stands in for a Chime is refused with the same words", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});

  expect(() =>
    render(<ChimeProvider chime={MESSAGE}>{null}</ChimeProvider>),
  ).toThrow(
    expect.objectContaining({
      name: "ChimeError",
      code: "INVALID_CONFIGURATION",
      operation: "ChimeProvider",
      message: `${MESSAGE} (ChimeProvider)`,
    }),
  );
});
