import { LanguageProvider, useLanguage } from "./src/localization/LanguageContext";
import { LanguageWelcome } from "./src/components/LanguagePicker";
import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppNavigator } from "./src/navigation/AppNavigator";
import { useAppFonts } from "./src/hooks/useAppFonts";
import { ActivityIndicator, Linking, View, Text } from "react-native";

/** Compose the root application providers and navigation. */
function AppContent() {
  const { ready, chosen, resetChoice } = useLanguage();
  const { user, loading } = useAuth();
  const [enteredThisVisit, setEnteredThisVisit] = useState(false);

  // Logging out stays on Login; a new signed-out app visit starts with language selection.
  useEffect(() => {
    if (user || chosen) setEnteredThisVisit(true);
  }, [user, chosen]);
  useEffect(() => {
    const subscription = Linking.addEventListener("url", () => {
      if (!loading && !user) {
        setEnteredThisVisit(false);
        resetChoice();
      }
    });
    return () => subscription.remove();
  }, [loading, user, resetChoice]);
  const [loaded, error] = useAppFonts();
  if (!ready || loading || (!loaded && !error))
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#faf5ef",
        }}
      >
        <ActivityIndicator color="#845334" />
        <Text>CinnAI</Text>
      </View>
    );
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {user || chosen || enteredThisVisit ? <AppNavigator /> : <LanguageWelcome />}
    </SafeAreaProvider>
  );
}

/** Restore authentication and language before selecting the initial screen. */
export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </LanguageProvider>
  );
}
