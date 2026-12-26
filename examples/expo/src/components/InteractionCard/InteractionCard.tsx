import type { InteractionSummary } from "@priemskiyyy/chime";
import { useChime } from "@priemskiyyy/chime-react";
import { ArrowClockwise, BellRinging, Trash } from "phosphor-react-native";
import type React from "react";
import { Text, View } from "react-native";
import { match } from "ts-pattern";

import { Button } from "src/components/Button/Button";
import { Card } from "src/components/Card/Card";
import { ReceiptView } from "src/components/ReceiptView/ReceiptView";
import { describeInteraction } from "src/formatting/describeInteraction";
import { describeResult } from "src/formatting/describeResult";
import { formatClockTime } from "src/formatting/formatClockTime";
import { useReceipt } from "src/hooks/useReceipt";

type InteractionActionsProps = {
  state: InteractionSummary["state"];
  onRetryPress: () => void;
  onDiscardPress: () => void;
};

const InteractionActions: React.FunctionComponent<InteractionActionsProps> = ({
  state,
  onRetryPress,
  onDiscardPress,
}) =>
  match(state)
    .with("failed", "uncertain", () => (
      <View className="flex-row gap-2">
        <Button
          label="Retry"
          variant="primary"
          size="sm"
          icon={ArrowClockwise}
          onPress={onRetryPress}
        />
        <Button
          label="Discard"
          variant="secondary"
          size="sm"
          icon={Trash}
          onPress={onDiscardPress}
        />
      </View>
    ))
    .with("pending", "handling", () => null)
    .exhaustive();

type InteractionCardProps = { interaction: InteractionSummary };

export const InteractionCard: React.FunctionComponent<InteractionCardProps> = ({
  interaction,
}) => {
  const chime = useChime();
  const { receipt, run } = useReceipt();
  const { title, status } = describeInteraction(interaction);

  const handleRetryPress = () => {
    run(async () =>
      describeResult(
        await chime.interactions.retry(
          interaction.id,
          interaction.state === "uncertain" ? { uncertain: true } : {},
        ),
      ),
    );
  };

  const handleDiscardPress = () => {
    run(async () =>
      describeResult(await chime.interactions.discard(interaction.id)),
    );
  };

  return (
    <Card title={title} icon={BellRinging} badge={status} hint={status.detail}>
      <Text className="text-xs text-faint">
        {`Captured ${formatClockTime(interaction.captured.at)} · ${interaction.attempts} attempts`}
      </Text>
      <InteractionActions
        state={interaction.state}
        onRetryPress={handleRetryPress}
        onDiscardPress={handleDiscardPress}
      />
      {receipt === null ? null : (
        <ReceiptView name="Interaction receipt" receipt={receipt} />
      )}
    </Card>
  );
};
