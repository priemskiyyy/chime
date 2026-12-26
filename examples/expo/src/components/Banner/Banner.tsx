import type { NativeAction } from "@priemskiyyy/chime";
import { X } from "phosphor-react-native";
import type React from "react";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { Button } from "src/components/Button/Button";
import { Glyph } from "src/components/Glyph/Glyph";
import type { PresentedNotification } from "src/device/types/PresentedNotification";
import type { SimulatedDevice } from "src/device/types/SimulatedDevice";

type BannerComposerProps = {
  composer: NonNullable<NativeAction["text"]>;
  text: string;
  onTextChange: (text: string) => void;
  onSendPress: () => void;
};

const BannerComposer: React.FunctionComponent<BannerComposerProps> = ({
  composer,
  text,
  onTextChange,
  onSendPress,
}) => (
  <View className="flex-row items-center gap-2">
    <TextInput
      aria-label={composer.placeholder}
      placeholder={composer.placeholder}
      placeholderTextColorClassName="accent-faint"
      value={text}
      onChangeText={onTextChange}
      className="flex-1 rounded-lg border border-border px-3 py-2 text-sm text-ink"
    />
    <Button
      label={composer.submit}
      variant="primary"
      size="sm"
      disabled={text.trim().length === 0}
      onPress={onSendPress}
    />
  </View>
);

type BannerProps = { device: SimulatedDevice; banner: PresentedNotification };

export const Banner: React.FunctionComponent<BannerProps> = ({
  device,
  banner,
}) => {
  const [composing, setComposing] = useState<string | null>(null);
  const [text, setText] = useState("");
  const composer = banner.actions.find(({ id }) => id === composing) ?? null;

  const handleActionPress = (action: NativeAction) => {
    if (action.text === undefined) {
      device.act(action.id, undefined);

      return;
    }

    setComposing(action.id);
  };

  const handleSendPress = () => {
    if (composer === null) {
      return;
    }

    device.act(composer.id, text.trim());
  };

  return (
    <View
      role="region"
      aria-label="Notification banner"
      className="gap-2.5 rounded-banner bg-surface p-2.5 shadow-banner"
    >
      <Pressable
        role="button"
        aria-label={`Open the notification: ${banner.content.title ?? ""}`}
        onPress={device.press}
        className="gap-1 rounded-2xl bg-sunken p-3"
      >
        <Text className="text-xs font-semibold text-subtle">RELAY · now</Text>
        {banner.content.title === undefined ? null : (
          <Text className="text-base font-bold text-ink">
            {banner.content.title}
          </Text>
        )}
        {banner.content.body === undefined ? null : (
          <Text numberOfLines={2} className="text-sm text-muted">
            {banner.content.body}
          </Text>
        )}
      </Pressable>
      <View className="flex-row items-center gap-2">
        {banner.actions.map((action) => (
          <Button
            key={action.id}
            label={action.title}
            variant="secondary"
            size="sm"
            onPress={() => handleActionPress(action)}
          />
        ))}
        <View className="flex-1 items-end">
          <Pressable
            role="button"
            aria-label="Dismiss the banner"
            hitSlop={10}
            onPress={device.dismissBanner}
          >
            <Glyph icon={X} color="subtle" size={16} weight="bold" />
          </Pressable>
        </View>
      </View>
      {composer?.text === undefined ? null : (
        <BannerComposer
          composer={composer.text}
          text={text}
          onTextChange={setText}
          onSendPress={handleSendPress}
        />
      )}
    </View>
  );
};
