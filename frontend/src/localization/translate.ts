import { translations } from "./translations";
export type Language = "en" | "si" | "ta";
export type MessageValues = Record<string, string | number>;
export const languages = [
  { code: "en", name: "English" },
  { code: "si", name: "සිංහල" },
  { code: "ta", name: "தமிழ்" },
] as const;
export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "si" || value === "ta";
}
export const localeFor = (language: Language) =>
  ({ en: "en-LK", si: "si-LK", ta: "ta-LK" })[language];

/** Substitute values after translation so names, identifiers and measurements are never translated. */
export function translate(
  text: string,
  language: Language,
  values: MessageValues = {},
): string {
  const key = text.replace(/\s+/g, " ").trim();
  const target = language === "en" ? undefined : translations[key]?.[language];
  if (target)
    return (
      (text.match(/^\s*/)?.[0] ?? "") +
      interpolate(target, values) +
      (text.match(/\s*$/)?.[0] ?? "")
    );
  if (language !== "en") {
    const throttle = key.match(
      /^Too many attempts\. Please wait (\d+) seconds before trying again\.$/,
    );
    if (throttle)
      return translate(
        "Too many attempts. Please wait {seconds} seconds before trying again.",
        language,
        { seconds: throttle[1]! },
      );
    // Prefixes are limited to owned display messages, not arbitrary word replacement.
    for (const prefix of ["Sample #", "Measured diameter: "]) {
      if (key.startsWith(prefix))
        return translate(prefix, language) + key.slice(prefix.length);
    }
  }
  return interpolate(text, values);
}
function interpolate(text: string, values: MessageValues) {
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match,
  );
}
