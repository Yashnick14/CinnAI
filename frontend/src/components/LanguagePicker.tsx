import { Pressable, ActivityIndicator, Image } from "./LocalizedNative";
import { useState } from "react";
import { View } from "react-native";
import { useLanguage } from "../localization/LanguageContext";
import { languages, type Language, translate } from "../localization/translate";
import { Text } from "./AppText";
import { Button, Card, Page, WarningMessage } from "./ui";
import { theme } from "../config/theme";

/** First-launch choice and the same accessible selection control in Settings. */
export function LanguagePicker({
  initial = false,
  compact = false,
  dropdown = false,
}: {
  initial?: boolean;
  compact?: boolean;
  dropdown?: boolean;
}) {
  const { language, setLanguage } = useLanguage();
  const [selected, select] = useState<Language>(language);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(!compact && !dropdown);
  async function choose(next: Language) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await setLanguage(next);
      if (dropdown) setExpanded(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  if (compact && !expanded)
    return (
      <Button title={"Change language"} secondary onPress={() => setExpanded(true)} />
    );
  const Container = dropdown ? View : Card;
  return (
    <Container style={{ gap: 18, zIndex: dropdown ? 10 : undefined }}>
      {initial && (
        <View style={{ alignItems: "center" }}>
          <Image
            source={require("../../assets/1-cropped-bg.png")}
            accessibilityLabel="CinnAI"
            resizeMode="contain"
            style={{ width: 170, height: 66 }}
          />
        </View>
      )}
      {!dropdown && (
        <Text
          style={{
            fontSize: initial ? 24 : 18,
            fontWeight: "700",
            color: theme.ink,
            textAlign: initial ? "center" : "left",
          }}
        >
          {initial
            ? "Choose your language"
            : dropdown
              ? "Preferred language"
              : "App language"}
        </Text>
      )}
      {initial && (
        <Text
          translate={false}
          style={{
            textAlign: "center",
            fontSize: 17,
            lineHeight: 28,
            color: theme.muted,
          }}
        >
          ඔබේ භාෂාව තෝරන්න{"\n"}உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்
        </Text>
      )}
      {dropdown && (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
          <Text
            style={{
              flex: 2,
              minWidth: 0,
              paddingTop: 14,
              fontSize: theme.bodyFontSize,
              color: theme.muted,
            }}
          >
            Language
          </Text>
          <View style={{ flex: 3, minWidth: 0, gap: 6 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Preferred language"
              accessibilityState={{ expanded, disabled: busy }}
              disabled={busy}
              onPress={() => setExpanded((value) => !value)}
              style={{
                minHeight: 54,
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderWidth: 1,
                borderColor: expanded ? theme.primary : theme.line,
                borderRadius: 12,
                backgroundColor: theme.paper,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <Text
                translate={false}
                style={{ flex: 1, fontSize: theme.bodyFontSize, color: theme.muted }}
              >
                {languages.find((item) => item.code === language)?.name}
              </Text>
              <Text translate={false} style={{ color: theme.muted, fontSize: 18 }}>
                {expanded ? "⌃" : "⌄"}
              </Text>
            </Pressable>
            {expanded && (
              <View
                style={{
                  position: "absolute",
                  top: "100%",
                  marginTop: 6,
                  left: 0,
                  right: 0,
                  zIndex: 20,
                  elevation: 8,
                  borderWidth: 1,
                  borderColor: theme.line,
                  borderRadius: 12,
                  overflow: "hidden",
                  backgroundColor: theme.paper,
                }}
              >
                {languages
                  .filter((item) => item.code !== language)
                  .map((item, index) => (
                    <Pressable
                      key={item.code}
                      accessibilityRole="button"
                      accessibilityLabel={item.name}
                      accessibilityState={{ disabled: busy }}
                      disabled={busy}
                      onPress={() => void choose(item.code)}
                      style={({ pressed }) => ({
                        minHeight: 48,
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        justifyContent: "center",
                        borderTopWidth: index === 0 ? 0 : 1,
                        borderTopColor: theme.line,
                        backgroundColor: pressed ? theme.cream : theme.paper,
                      })}
                    >
                      <Text
                        translate={false}
                        style={{ fontSize: theme.bodyFontSize, color: theme.muted }}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  ))}
              </View>
            )}
          </View>
        </View>
      )}
      {!dropdown &&
        languages.map((item) => (
          <Pressable
            key={item.code}
            accessibilityRole="radio"
            accessibilityLabel={item.name}
            accessibilityState={{
              selected: (initial ? selected : language) === item.code,
              disabled: busy,
            }}
            disabled={busy}
            onPress={() => (initial ? select(item.code) : void choose(item.code))}
            style={{
              minHeight: 58,
              padding: 16,
              borderRadius: 12,
              borderWidth: 2,
              borderColor:
                (initial ? selected : language) === item.code
                  ? theme.primary
                  : theme.line,
              backgroundColor: theme.paper,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Text translate={false} style={{ fontSize: 18, color: theme.ink }}>
              {item.name}
            </Text>
            <Text translate={false} style={{ color: theme.primary }}>
              {(initial ? selected : language) === item.code ? "●" : "○"}
            </Text>
          </Pressable>
        ))}
      {failed && (
        <WarningMessage
          text={translate("Could not save language. Please try again.", selected)}
          error
        />
      )}
      {initial && (
        <Button
          title={translate("Continue", selected)}
          busy={busy}
          onPress={() => void choose(selected)}
        />
      )}
      {!initial && busy && <ActivityIndicator color={theme.primary} />}
      {compact && (
        <Button
          title="Close"
          secondary
          disabled={busy}
          onPress={() => setExpanded(false)}
        />
      )}
    </Container>
  );
}
export function LanguageWelcome() {
  return (
    <Page topInset>
      <View
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
          paddingVertical: 30,
        }}
      >
        <LanguagePicker initial />
      </View>
    </Page>
  );
}
