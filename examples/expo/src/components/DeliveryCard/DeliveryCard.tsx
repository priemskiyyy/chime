import { useChime } from "@priemskiyyy/chime-react";
import { Bell, BellSimple, Timer, Trash, X } from "phosphor-react-native";
import type React from "react";
import { View } from "react-native";

import { DRAFTS } from "src/chime/constants/drafts";
import { Button } from "src/components/Button/Button";
import { Card } from "src/components/Card/Card";
import { ReceiptView } from "src/components/ReceiptView/ReceiptView";
import { RefList } from "src/components/RefList/RefList";
import { describeRemoval } from "src/formatting/describeRemoval";
import { describeResult } from "src/formatting/describeResult";
import { useNotificationLists } from "src/hooks/useNotificationLists";
import { useReceipt } from "src/hooks/useReceipt";

const SCHEDULE_DELAY = 10_000;

export const DeliveryCard: React.FunctionComponent = () => {
  const chime = useChime();
  const { receipt, run } = useReceipt();
  const { shown, scheduled, refresh, read } = useNotificationLists();

  const handleDisplayPress = () => {
    run(async () => {
      const result = await chime.display(DRAFTS.message);

      refresh();

      return describeResult(result);
    });
  };

  const handleSchedulePress = () => {
    run(async () => {
      const result = await chime.schedule({
        ...DRAFTS.reminder,
        trigger: { at: Date.now() + SCHEDULE_DELAY },
      });

      refresh();

      return describeResult(result);
    });
  };

  const handleCancelPress = () => {
    run(async () => {
      const listed = await read();

      const results = await Promise.all(
        listed.scheduled.map((ref) => chime.scheduled.cancel(ref)),
      );

      refresh();

      return describeRemoval(results, "scheduled");
    });
  };

  const handleDismissPress = () => {
    run(async () => {
      const listed = await read();

      const results = await Promise.all(
        listed.shown.map((ref) => chime.displayed.dismiss(ref)),
      );

      refresh();

      return describeRemoval(results, "shown");
    });
  };

  return (
    <Card
      title="Show it"
      icon={BellSimple}
      badge={{ label: `${shown.length} shown`, tone: "accent" }}
      hint="Try this: display Ada's message now, or schedule a reminder and watch it arrive in ten seconds. Chime answers with a receipt, and the lists below come from the OS."
    >
      <View className="flex-row flex-wrap gap-2">
        <Button
          label="Display now"
          variant="primary"
          icon={Bell}
          onPress={handleDisplayPress}
        />
        <Button
          label="Schedule in 10 s"
          variant="secondary"
          icon={Timer}
          onPress={handleSchedulePress}
        />
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button
          label="Cancel scheduled"
          variant="ghost"
          size="sm"
          icon={X}
          onPress={handleCancelPress}
        />
        <Button
          label="Dismiss shown"
          variant="ghost"
          size="sm"
          icon={Trash}
          onPress={handleDismissPress}
        />
      </View>
      {receipt === null ? null : (
        <ReceiptView name="Delivery receipt" receipt={receipt} />
      )}
      <RefList name="Shown" refs={shown} />
      <RefList name="Scheduled" refs={scheduled} />
    </Card>
  );
};
