import { translations } from "./translations";
type Catalogue = Record<string, string>;
const remote: Record<"si" | "ta", Catalogue> = { si: {}, ta: {} };

/** Only accept the requested script and plain UI labels, never markup or variables. */
export function installCatalogue(language: "si" | "ta", data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const script = language === "si" ? /[\u0D80-\u0DFF]/ : /[\u0B80-\u0BFF]/;
  const entries = Object.entries(data).filter(
    ([key, value]) =>
      !/[{}0-9]/.test(key) &&
      typeof value === "string" &&
      script.test(value) &&
      !/[<>{}]/.test(value),
  );
  if (!entries.length) return false;
  remote[language] = Object.fromEntries(entries);
  return true;
}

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
  const target =
    language === "en"
      ? undefined
      : Object.hasOwn(remote[language], key)
        ? remote[language][key]
        : translations[key]?.[language];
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
