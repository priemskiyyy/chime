import { ChatsCircle } from "phosphor-react-native";
import type React from "react";
import { Text } from "react-native";

import { Card } from "src/components/Card/Card";
import { useLab } from "src/hooks/useLab";
import { useObservable } from "src/hooks/useObservable";

export const RelayCard: React.FunctionComponent = () => {
  const { app } = useLab();
  const last = useObservable(app.last);
  const offline = useObservable(app.offline);

  return (
    <Card
      title="Relay"
      icon={ChatsCircle}
      badge={
        offline
          ? { label: "Server offline", tone: "danger" }
          : { label: "Server online", tone: "positive" }
      }
      hint="Where a notification lands. Open one, or reply from it, and Relay says what it did."
    >
      <Text className="text-sm text-ink">
        {last ?? "Nothing has reached Relay yet."}
      </Text>
    </Card>
  );
};
