import { loadLanguagePreference, saveLanguagePreference } from "./preferences";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { translate, type Language, type MessageValues } from "./translate";

const LanguageContext = createContext({
  language: "en" as Language,
  ready: false,
  chosen: false,
  resetChoice: () => {},
  setLanguage: async (_language: Language): Promise<void> => {},
  t: (text: string, _values?: MessageValues) => text,
});

/** Restore only a language code; never store account or grading data in this preference. */
export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, updateLanguage] = useState<Language>("en");
  const [ready, setReady] = useState(false);
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    let active = true;
    loadLanguagePreference(AsyncStorage)
      .then((value) => {
        if (active && value !== null) {
          updateLanguage(value);
          // Restore the language, but require confirmation on a new signed-out visit.
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);
  async function setLanguage(next: Language) {
    // Save before committing the selection so storage failures remain visible and retryable.
    await saveLanguagePreference(AsyncStorage, next);
    updateLanguage(next);
    setChosen(true);
  }
  return (
    <LanguageContext.Provider
      value={{
        language,
        ready,
        chosen,
        resetChoice: () => setChosen(false),
        setLanguage,
        t: (text, values) => translate(text, language, values),
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
export const useLanguage = () => useContext(LanguageContext);
