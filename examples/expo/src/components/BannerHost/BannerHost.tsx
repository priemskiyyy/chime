import type React from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Banner } from "src/components/Banner/Banner";
import type { SimulatedDevice } from "src/device/types/SimulatedDevice";
import { useObservable } from "src/hooks/useObservable";

type BannerHostProps = { device: SimulatedDevice };

export const BannerHost: React.FunctionComponent<BannerHostProps> = ({
  device,
}) => {
  const insets = useSafeAreaInsets();
  const banner = useObservable(device.banner);

  if (banner === null) {
    return null;
  }

  return (
    <View className="absolute inset-x-3 z-10" style={{ top: insets.top + 8 }}>
      <Banner key={banner.id} device={device} banner={banner} />
    </View>
  );
};
