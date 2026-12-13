import { isLanguage, type Language } from "./translate";
export const LANGUAGE_STORAGE_KEY =
  process.env.EXPO_PUBLIC_LANGUAGE_STORAGE_KEY?.trim() || "@cinnai/language";
type PreferenceStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};
/** Invalid, missing or inaccessible preferences return to the first-launch chooser. */
export async function loadLanguagePreference(
  storage: PreferenceStorage,
): Promise<Language | null> {
  try {
    const value = await storage.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}
/** Only a validated language code is written; failures are surfaced to the picker. */
export async function saveLanguagePreference(
  storage: PreferenceStorage,
  language: Language,
) {
  if (!isLanguage(language)) throw new Error("Unsupported language");
  await storage.setItem(LANGUAGE_STORAGE_KEY, language);
}
