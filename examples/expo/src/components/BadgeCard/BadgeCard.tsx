import { useChime, useNotificationBadge } from "@priemskiyyy/chime-react";
import { Hash } from "phosphor-react-native";
import type React from "react";
import { useEffect, useRef } from "react";
import { View } from "react-native";

import { Button } from "src/components/Button/Button";
import { Card } from "src/components/Card/Card";
import { ReceiptView } from "src/components/ReceiptView/ReceiptView";
import { describeResult } from "src/formatting/describeResult";
import { useLab } from "src/hooks/useLab";
import { useObservable } from "src/hooks/useObservable";
import { useReceipt } from "src/hooks/useReceipt";
import { settle } from "src/utils/settle";

export const BadgeCard: React.FunctionComponent = () => {
  const chime = useChime();
  const { status, value } = useNotificationBadge();
  const { receipt, run } = useReceipt();
  const { execution } = useLab();
  const { visibility } = useObservable(execution);
  const previous = useRef(visibility);

  // A push or the OS changes the badge while the app is behind and tells Chime nothing, so read it when the app returns to the front.
  useEffect(() => {
    if (previous.current !== "active" && visibility === "active") {
      settle(chime.badge.refresh());
    }

    previous.current = visibility;
  }, [chime, visibility]);

  const handleAddPress = () => {
    run(async () => describeResult(await chime.badge.set((value ?? 0) + 1)));
  };

  const handleClearPress = () => {
    run(async () => describeResult(await chime.badge.set(0)));
  };

  const handleReadPress = () => {
    run(async () => describeResult(await chime.badge.refresh()));
  };

  return (
    <Card
      title="App icon badge"
      icon={Hash}
      badge={
        value === null
          ? { label: "Not read", tone: "neutral" }
          : status === "error"
            ? { label: `${value} unread, in doubt`, tone: "warning" }
            : { label: `${value} unread`, tone: "accent" }
      }
      hint="Try this: add one, then read it back. The count is known only after a native read or an accepted write, and shows in doubt when the last read failed or a write timed out; on iOS it needs the badge permission."
    >
      <View className="flex-row flex-wrap gap-2">
        <Button
          label="Add one"
          variant="secondary"
          size="sm"
          onPress={handleAddPress}
        />
        <Button
          label="Clear"
          variant="secondary"
          size="sm"
          onPress={handleClearPress}
        />
        <Button
          label="Read it"
          variant="ghost"
          size="sm"
          onPress={handleReadPress}
        />
      </View>
      {receipt === null ? null : (
        <ReceiptView name="Badge receipt" receipt={receipt} />
      )}
    </Card>
  );
};
