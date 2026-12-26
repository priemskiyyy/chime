import { useChime, useNotificationPermission } from "@priemskiyyy/chime-react";
import { ShieldCheck } from "phosphor-react-native";
import type React from "react";
import { Linking, Text, View } from "react-native";
import { match } from "ts-pattern";

import { Button } from "src/components/Button/Button";
import { Card } from "src/components/Card/Card";
import { describePermission } from "src/formatting/describePermission";
import { useLab } from "src/hooks/useLab";
import { getPermissionAction } from "src/utils/getPermissionAction";
import { settle } from "src/utils/settle";

export const PermissionCard: React.FunctionComponent = () => {
  const chime = useChime();
  const lab = useLab();
  const permission = useNotificationPermission();
  const status = describePermission(permission);

  const action = getPermissionAction({
    permission,
    simulated: lab.device !== null,
  });

  const handleAskPress = () => {
    settle(chime.permissions.request());
  };

  const handleSettingsPress = () => {
    settle(Linking.openSettings());
  };

  const handleRefreshPress = () => {
    settle(chime.permissions.refresh());
  };

  return (
    <Card
      title="Permission"
      icon={ShieldCheck}
      badge={{ label: status.label, tone: status.tone }}
      hint="Try this: ask. iOS prompts once and Android at most twice; after that only the person can change it, in Settings. Chime never asks on its own."
    >
      <Text className="text-sm text-ink">{status.detail}</Text>
      <Text className="font-mono text-xs text-subtle">
        {`authorization ${permission.authorization}, canAsk ${permission.canAsk}, status ${permission.status}`}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {match(action)
          .with("ask", () => (
            <Button
              label="Ask for permission"
              variant="primary"
              disabled={permission.authorization === "authorized"}
              onPress={handleAskPress}
            />
          ))
          .with("open-settings", () => (
            <Button
              label="Open Settings"
              variant="primary"
              onPress={handleSettingsPress}
            />
          ))
          .with("explain-settings", () => (
            <Text className="w-full text-sm text-muted">
              The simulated phone has no Settings app. The Notifications denied
              switch in Break stands in for it.
            </Text>
          ))
          .exhaustive()}
        <Button
          label="Read it again"
          variant="secondary"
          onPress={handleRefreshPress}
        />
      </View>
    </Card>
  );
};
