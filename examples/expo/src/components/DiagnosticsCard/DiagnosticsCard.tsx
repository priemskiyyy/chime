import { useChime } from "@priemskiyyy/chime-react";
import { Stethoscope } from "phosphor-react-native";
import type React from "react";
import { Text, View } from "react-native";

import { Card } from "src/components/Card/Card";
import { formatClockTime } from "src/formatting/formatClockTime";
import { useObservable } from "src/hooks/useObservable";

const LINES = 30;

export const DiagnosticsCard: React.FunctionComponent = () => {
  const chime = useChime();
  const { history } = useObservable(chime.diagnostics);
  const entries = history.slice(-LINES).reverse();

  return (
    <Card
      title="Diagnostics"
      icon={Stethoscope}
      badge={{ label: `${history.length} kept`, tone: "neutral" }}
      hint="chime.diagnostics: redacted facts about what the runtime did. They carry codes only, never data, replies or provider text."
    >
      {entries.length === 0 ? (
        <Text className="text-sm text-subtle">Nothing recorded yet.</Text>
      ) : null}
      {entries.map((entry) => (
        <View key={entry.sequence} className="gap-px py-1">
          <Text className="font-mono text-sm text-accent-ink">
            {entry.code}
          </Text>
          <Text className="font-mono text-xs text-faint">
            {`#${entry.sequence} · ${formatClockTime(entry.timestamp)}`}
          </Text>
        </View>
      ))}
    </Card>
  );
};
