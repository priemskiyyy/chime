import { clsx } from "clsx";
import type { Icon } from "phosphor-react-native";
import type React from "react";
import type { ComponentProps } from "react";
import { Pressable, Text } from "react-native";

import { Glyph } from "src/components/Glyph/Glyph";

type ButtonProps = {
  label: string;
  variant: "primary" | "secondary" | "ghost";
  size?: "md" | "sm";
  icon?: Icon;
  disabled?: boolean;
  onPress: () => void;
};

const VARIANT_CLASSES = {
  primary: {
    button: "border-accent bg-accent active:bg-accent-pressed",
    label: "text-on-accent",
    glyph: "on-accent",
  },
  secondary: {
    button: "border-border bg-surface active:bg-sunken",
    label: "text-ink",
    glyph: "ink",
  },
  ghost: {
    button: "border-transparent bg-transparent active:bg-accent-soft",
    label: "text-accent",
    glyph: "accent",
  },
} satisfies Record<
  ButtonProps["variant"],
  {
    button: string;
    label: string;
    glyph: ComponentProps<typeof Glyph>["color"];
  }
>;

const SIZE_CLASSES = {
  md: { button: "gap-2 rounded-xl px-4 py-3", label: "text-base", glyph: 18 },
  sm: { button: "gap-1.5 rounded-lg px-3 py-2", label: "text-sm", glyph: 15 },
} satisfies Record<
  NonNullable<ButtonProps["size"]>,
  { button: string; label: string; glyph: number }
>;

export const Button: React.FunctionComponent<ButtonProps> = ({
  label,
  variant,
  size = "md",
  icon: ButtonIcon,
  disabled = false,
  onPress,
}) => {
  const variantClasses = VARIANT_CLASSES[variant];
  const sizeClasses = SIZE_CLASSES[size];

  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      className={clsx(
        "flex-row items-center justify-center border",
        variantClasses.button,
        sizeClasses.button,
        { "opacity-45": disabled },
      )}
    >
      {ButtonIcon === undefined ? null : (
        <Glyph
          icon={ButtonIcon}
          color={variantClasses.glyph}
          size={sizeClasses.glyph}
          weight="bold"
        />
      )}
      <Text
        className={clsx(
          "font-semibold",
          variantClasses.label,
          sizeClasses.label,
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
};
