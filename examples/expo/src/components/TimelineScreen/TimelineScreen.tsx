import { clsx } from "clsx";
import { Rows } from "phosphor-react-native";
import type React from "react";
import { Text, View } from "react-native";

import { Card } from "src/components/Card/Card";
import { DiagnosticsCard } from "src/components/DiagnosticsCard/DiagnosticsCard";
import { Screen } from "src/components/Screen/Screen";
import { formatClockTime } from "src/formatting/formatClockTime";
import { useLab } from "src/hooks/useLab";
import { useObservable } from "src/hooks/useObservable";
import type { TimelineEntry } from "src/lab/types/TimelineEntry";
import { TONE_CLASSES } from "src/utils/constants/toneClasses";

const LINES = 60;

type TimelineRowProps = { entry: TimelineEntry };

const TimelineRow: React.FunctionComponent<TimelineRowProps> = ({ entry }) => (
  <View role="listitem" className="flex-row gap-3 py-2.5">
    <View
      className={clsx(
        "mt-1.5 size-2 rounded-full",
        TONE_CLASSES[entry.tone].strong,
      )}
    />
    <View className="flex-1 gap-1">
      <Text className="text-sm text-ink">{entry.line}</Text>
      <Text className="font-mono text-xs text-faint">
        {`${entry.source} · ${formatClockTime(entry.timestamp)}`}
      </Text>
    </View>
  </View>
);

export const TimelineScreen: React.FunctionComponent = () => {
  const lab = useLab();
  const timeline = useObservable(lab.timeline.log);

  return (
    <Screen
      title="Timeline"
      hint="chime.events.on(): every event Chime emits, newest first, beside what the device and Relay did."
    >
      <Card
        title="Events"
        icon={Rows}
        badge={{ label: `${timeline.length} lines`, tone: "neutral" }}
        hint="A notification that arrives while the app is open, a press or reply, a new push token and an error land here. A permission change adds no line: read it on the Permission card."
      >
        <View role="list" aria-label="Events">
          {timeline.slice(0, LINES).map((entry) => (
            <TimelineRow key={entry.id} entry={entry} />
          ))}
        </View>
      </Card>
      <DiagnosticsCard />
    </Screen>
  );
};
