import type { Tone } from "src/types/Tone";
import { createValueStore } from "src/utils/createValueStore";

/**
 * Relay, the team chat the notifications belong to: the line that says what
 * the last notification did, and a server that can go offline. A reply that
 * cannot reach the server throws, which is how a consumer's handler fails.
 */
export const createRelayApp = ({
  log,
}: {
  log: (line: string, tone: Tone) => void;
}) => {
  const last = createValueStore<string | null>(null);
  const offline = createValueStore(false);

  const say = (line: string, tone: Tone) => {
    last.set(line);
    log(line, tone);
  };

  return {
    last: { get: last.get, subscribe: last.subscribe },
    offline: { get: offline.get, subscribe: offline.subscribe },
    openConversation: (conversation: { id: string }, note?: string) => {
      say(
        note === undefined
          ? `Relay opened #${conversation.id}`
          : `Relay opened #${conversation.id} for the reminder "${note}"`,
        "positive",
      );
    },
    sendReply: (conversation: { id: string }, text: string) => {
      if (offline.get()) {
        throw new Error("Relay's server is offline.");
      }

      say(`Relay sent "${text}" to #${conversation.id}`, "positive");
    },
    setOffline: (on: boolean) => {
      offline.set(on);
      log(
        on ? "Relay's server went offline" : "Relay's server is back",
        on ? "warning" : "neutral",
      );
    },
  };
};
