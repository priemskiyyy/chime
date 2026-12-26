import type React from "react";
import type { ReactNode } from "react";
import { ScrollView, Text } from "react-native";

type ScreenProps = { title: string; hint: string; children: ReactNode };

export const Screen: React.FunctionComponent<ScreenProps> = ({
  title,
  hint,
  children,
}) => (
  <ScrollView contentContainerClassName="gap-3.5 px-4 pt-1 pb-6">
    <Text role="heading" className="text-xl font-bold text-ink">
      {title}
    </Text>
    <Text className="-mt-2.5 text-sm text-subtle">{hint}</Text>
    {children}
  </ScrollView>
);
