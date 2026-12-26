import "src/global.css";

import { registerRootComponent } from "expo";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Application } from "src/Application";
import { startLab } from "src/lab/startLab";

// Created once, outside React, so a rerender can never start a second Chime. The platform file decides what it runs on.
const lab = startLab();

const Root: React.FunctionComponent = () => (
  <SafeAreaProvider>
    <Application lab={lab} />
  </SafeAreaProvider>
);

registerRootComponent(Root);
