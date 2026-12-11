import { forwardRef } from "react";
import { TextInput as NativeInput, type TextInputProps } from "react-native";
import { useLanguage } from "../localization/LanguageContext";

/** Translate input chrome without ever translating the entered value. */
export const TextInput = forwardRef<NativeInput, TextInputProps>(
  function TextInput(props, ref) {
    const { language, t } = useLanguage();
    return (
      <NativeInput
        {...props}
        ref={ref}
        placeholder={props.placeholder && t(props.placeholder)}
        accessibilityLabel={props.accessibilityLabel && t(props.accessibilityLabel)}
        style={[props.style, language !== "en" && { fontFamily: undefined }]}
      />
    );
  },
);
