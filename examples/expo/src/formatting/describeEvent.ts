import type { ChimeEvents, PushEndpoint } from "@priemskiyyy/chime";
import type { RelaySchema } from "src/chime/types/RelaySchema";
import { NOTIFICATION_NAMES } from "src/formatting/constants/notificationNames";
import { describePush } from "src/formatting/describePush";
import { formatCount } from "src/formatting/formatCount";
import { formatShortValue } from "src/formatting/formatShortValue";
import type { Tone } from "src/types/Tone";
import { match } from "ts-pattern";

type RelayEvents = ChimeEvents<RelaySchema, PushEndpoint, object>;

type EventInput = {
  [TName in keyof RelayEvents]: { name: TName; event: RelayEvents[TName] };
}[keyof RelayEvents];

type DescribedEvent = { line: string; tone: Tone };

const ORIGINS = {
  local: "Relay itself",
  remote: "a push",
  unknown: "an unknown source",
} satisfies Record<RelayEvents["received"]["origin"], string>;

const PHASES = {
  foreground: "in front",
  background: "in the background",
  unknown: "in an unknown state",
} satisfies Record<RelayEvents["received"]["execution"]["phase"], string>;

const UNRECOGNIZED = {
  "missing-envelope": "it carries no Chime data",
  "unknown-type": "its type is not in Relay's schema",
  "unsupported-version": "its protocol version is not supported",
} satisfies Record<RelayEvents["unrecognized"]["reason"], string>;

/** One event of `chime.events.on()` as a line of the timeline: what it says and the tone it is drawn in. */
export const describeEvent = (input: EventInput): DescribedEvent =>
  match<EventInput, DescribedEvent>(input)
    .with({ name: "received" }, ({ event }) => {
      const { notification, origin, execution } = event;
      const name = NOTIFICATION_NAMES[notification.type] ?? notification.type;

      const text =
        notification.content.title ?? notification.content.body ?? "";

      return {
        tone: "info",
        line: `${name} "${text}" arrived from ${ORIGINS[origin]} while the app was ${PHASES[execution.phase]}`,
      };
    })
    .with({ name: "interaction" }, ({ event: { interaction } }) => {
      const name = NOTIFICATION_NAMES[interaction.type] ?? interaction.type;

      return match<typeof interaction, DescribedEvent>(interaction)
        .with({ kind: "press" }, () => ({
          tone: "accent",
          line: `${name} tapped`,
        }))
        .with({ kind: "dismiss" }, () => ({
          tone: "accent",
          line: `${name} dismissed`,
        }))
        .with({ kind: "action" }, ({ action, input: typed }) => ({
          tone: "accent",
          line:
            typed === undefined
              ? `${name}: the ${action} button was used`
              : `${name}: the ${action} button was used with "${typed}"`,
        }))
        .exhaustive();
    })
    .with({ name: "invalid" }, ({ event }) => ({
      tone: "danger",
      line: `Rejected a notification: ${event.error.message}`,
    }))
    .with({ name: "unrecognized" }, ({ event }) => ({
      tone: "warning",
      line: `Left a notification to the OS: ${UNRECOGNIZED[event.reason]}`,
    }))
    .with({ name: "registrationChanged" }, ({ event }) => {
      const status = describePush(event);
      const [endpoint] = event.endpoints;

      return {
        tone: status.tone,
        line:
          endpoint === undefined
            ? `Push is ${status.label.toLowerCase()}, with no endpoint`
            : `Push is ${status.label.toLowerCase()}: ${endpoint.kind} ${formatShortValue(endpoint.value)}, ${formatCount(event.endpoints.length, "endpoint")}`,
      };
    })
    .with({ name: "error" }, ({ event }) => ({
      tone: "danger",
      line: `Error: ${event.error.message}`,
    }))
    .exhaustive();
