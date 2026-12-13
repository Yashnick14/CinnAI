import { forwardRef, type ComponentProps, type ComponentRef } from "react";
import {
  Pressable as NativePressable,
  Switch as NativeSwitch,
  Image as NativeImage,
  ActivityIndicator as NativeActivityIndicator,
} from "react-native";
import { useLanguage } from "../localization/LanguageContext";

/** Keep accessibility chrome in the selected language without changing values or handlers. */
export const Pressable = forwardRef<
  ComponentRef<typeof NativePressable>,
  ComponentProps<typeof NativePressable> & {
    translateHint?: boolean;
    translateLabel?: boolean;
  }
>(function Pressable({ translateHint = true, translateLabel = true, ...props }, ref) {
  const { t } = useLanguage();
  return (
    <NativePressable
      {...props}
      ref={ref}
      accessibilityLabel={
        translateLabel && props.accessibilityLabel
          ? t(props.accessibilityLabel)
          : props.accessibilityLabel
      }
      accessibilityHint={
        translateHint && props.accessibilityHint
          ? t(props.accessibilityHint)
          : props.accessibilityHint
      }
    />
  );
});
export function Switch(props: ComponentProps<typeof NativeSwitch>) {
  const { t } = useLanguage();
  return (
    <NativeSwitch
      {...props}
      accessibilityLabel={props.accessibilityLabel && t(props.accessibilityLabel)}
    />
  );
}
export function Image(props: ComponentProps<typeof NativeImage>) {
  const { t } = useLanguage();
  return (
    <NativeImage
      {...props}
      accessibilityLabel={props.accessibilityLabel && t(props.accessibilityLabel)}
    />
  );
}
export function ActivityIndicator(
  props: ComponentProps<typeof NativeActivityIndicator>,
) {
  const { t } = useLanguage();
  return (
    <NativeActivityIndicator
      {...props}
      accessibilityLabel={props.accessibilityLabel && t(props.accessibilityLabel)}
    />
  );
}
