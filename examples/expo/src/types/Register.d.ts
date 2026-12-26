import type { createRelayChime } from "src/chime/createRelayChime";

// Declaration merging needs an interface: this is how every hook of the binding learns Relay's Chime.
declare module "@priemskiyyy/chime-react" {
  interface Register {
    chime: ReturnType<typeof createRelayChime>;
  }
}
