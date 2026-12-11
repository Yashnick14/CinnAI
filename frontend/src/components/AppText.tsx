import { Text as NativeText, StyleSheet, type TextProps } from "react-native";
import { type ReactNode } from "react";
import { useLanguage } from "../localization/LanguageContext";

/** Translate owned UI messages only. Free-form user content opts out with translate={false}. */
export function Text({
  style,
  children,
  translate = true,
  ...props
}: TextProps & { translate?: boolean }) {
  const { language, t } = useLanguage();
  const flat = StyleSheet.flatten(style);
  const weight = flat?.fontWeight;
  const fontFamily =
    weight === "bold" || Number(weight) >= 700
      ? "Poppins_700Bold"
      : Number(weight) >= 500
        ? "Poppins_600SemiBold"
        : "Poppins_400Regular";
  function localize(child: ReactNode): ReactNode {
    if (typeof child === "string") return t(child);
    if (Array.isArray(child)) return child.map(localize);
    return child;
  }
  // Native system fonts contain Sinhala/Tamil glyphs; keep native shaping and weight.
  const nativeScript =
    language !== "en" || /[\u0B80-\u0BFF\u0D80-\u0DFF]/.test(String(children));
  return (
    <NativeText
      {...props}
      accessibilityLabel={props.accessibilityLabel && t(props.accessibilityLabel)}
      style={[
        style,
        nativeScript
          ? {
              fontFamily: undefined,
              letterSpacing: 0,
              lineHeight: Math.max(flat?.lineHeight ?? 0, (flat?.fontSize ?? 14) * 1.6),
            }
          : { fontFamily, fontWeight: "normal" },
      ]}
    >
      {translate ? localize(children) : children}
    </NativeText>
  );
}
