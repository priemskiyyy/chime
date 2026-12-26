import type { Icon, IconWeight } from "phosphor-react-native";
import type React from "react";
import { useCSSVariable } from "uniwind";

type GlyphProps = {
  icon: Icon;
  color: "accent" | "faint" | "ink" | "on-accent" | "subtle";
  size: number;
  weight: IconWeight;
};

/** An icon in one of the theme's colors. A class cannot reach an SVG fill, so the token is read as a value. */
export const Glyph: React.FunctionComponent<GlyphProps> = ({
  icon: GlyphIcon,
  color,
  size,
  weight,
}) => {
  const value = useCSSVariable(`--color-${color}`);

  if (typeof value !== "string") {
    return <GlyphIcon size={size} weight={weight} />;
  }

  return <GlyphIcon size={size} weight={weight} color={value} />;
};
