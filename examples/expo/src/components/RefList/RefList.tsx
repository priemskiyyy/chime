import type { NotificationRef } from "@priemskiyyy/chime";
import type React from "react";
import { Text, View } from "react-native";

import { formatCount } from "src/formatting/formatCount";

type RefListProps = { name: string; refs: NotificationRef[] };

export const RefList: React.FunctionComponent<RefListProps> = ({
  name,
  refs,
}) => (
  <View role="list" aria-label={name} className="gap-0.5">
    <Text className="text-sm font-semibold text-muted">
      {name}: {formatCount(refs.length, "notification")}
    </Text>
    {refs.map((ref) => (
      <Text
        key={ref.native.id}
        role="listitem"
        className="font-mono text-xs text-subtle"
      >
        {ref.id}
      </Text>
    ))}
  </View>
);
