import { BatchManagementCard } from "../../components/BatchManagementCard";
import { View } from "react-native";
import { LanguagePicker } from "../../components/LanguagePicker";
import { ReportSettingsCard } from "../../components/ReportSettingsCard";
import { Text } from "../../components/AppText";
import { APP } from "../../config/app";
import { theme } from "../../config/theme";
import { REFERENCE_COIN_DIAMETER_MM, SUPPORTED_GRADES } from "../../config/grading";
import { Card, Heading, Page } from "../../components/ui";

/** Keep labels and wrapping values in separate, consistently sized columns. */
function AboutDetail({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 16 }}>
      <Text
        style={{
          flex: 2,
          minWidth: 0,
          fontSize: theme.bodyFontSize,
          color: theme.muted,
          lineHeight: 24,
        }}
      >
        {label}
      </Text>
      <Text
        style={{
          flex: 3,
          minWidth: 0,
          fontSize: theme.bodyFontSize,
          color: theme.muted,
          lineHeight: 24,
          textAlign: "right",
        }}
      >
        {value}
      </Text>
    </View>
  );
}

/** Display language preferences and concise application reference details. */
export function SettingsScreen() {
  return (
    <Page>
      <Heading title="Settings & About" />
      <Card style={{ gap: 16, zIndex: 10, overflow: "visible" }}>
        <LanguagePicker dropdown />
        <AboutDetail label="App name" value="CinnAI" />
        <AboutDetail label="App version" value={APP.version} />
        <View style={{ height: 1, backgroundColor: theme.line }} />
        <AboutDetail label="Supported grades" value={SUPPORTED_GRADES.join(", ")} />
        <AboutDetail
          label="Reference coin"
          value={`Rs. 10 - ${REFERENCE_COIN_DIAMETER_MM} mm`}
        />
        <AboutDetail label="Grading method" value="Diameter-based grading" />
      </Card>
      <BatchManagementCard />
      <ReportSettingsCard />
    </Page>
  );
}
