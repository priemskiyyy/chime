/** What the simulated OS did with a push: showed it, kept it from showing, left it unrecognized, showed it behind the app's back or dropped it. */
export type Delivery =
  "shown" | "kept" | "unrecognized" | "background" | "dropped";
