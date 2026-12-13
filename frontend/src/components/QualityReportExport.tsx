import { flushTranslations } from "../localization/translate";
import { qualityCsv } from "../services/qualityCsv";
import { exportCsv } from "../services/exportCsv";
import { cloudRequest } from "../services/cloudApi";
import { z } from "zod";
import { useLanguage } from "../localization/LanguageContext";
import { Pressable } from "./LocalizedNative";
import { TextInput } from "./LocalizedInput";
import { loadReportSettings, type ReportSettings } from "../services/reportSettings";
import { useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Text } from "./AppText";
import { Body, Button, Card, Label, WarningMessage } from "./ui";
import { theme } from "../config/theme";
import { useAuth } from "../context/AuthContext";
import { firebaseAuth } from "../services/firebaseAuth";
import { adminReportRecords } from "../services/adminReports";
import {
  reportRange,
  formatReportDateInput,
  qualityReportHtml,
  summarizeQuality,
  type ReportPeriod,
} from "../services/qualityReport";
import { prepareReportExport } from "../services/exportQualityReport";
import type { GradingResult } from "../types/grading";
import { errorMessage } from "../utils/format";

/** Export a freshly fetched account report independently of history search filters. */
export function QualityReportExport({
  records,
  settings,
  loading,
  unavailable,
  reportUser = "",
  reportLabel,
  reportBatch = "",
  reportBatchName = "",
}: {
  records: GradingResult[];
  settings: ReportSettings | null;
  loading: boolean;
  unavailable: boolean;
  reportUser?: string;
  reportLabel?: string;
  reportBatch?: string;
  reportBatchName?: string;
}) {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [period, setPeriod] = useState<ReportPeriod>("day");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  let reportMessage = "";
  if (!loading && !unavailable && settings) {
    try {
      const now = new Date();
      if (
        !summarizeQuality(
          records.filter((r) => !reportBatch || r.batchId === reportBatch),
          reportRange(period, now, from, to, language),
          now,
          settings.include_non_export_quality,
        ).assessments
      )
        reportMessage = "No records found";
    } catch (e) {
      reportMessage = errorMessage(e);
    }
  }
  async function generate(format: "pdf" | "csv" = "pdf") {
    if (lock.current || loading || unavailable || !settings || reportMessage) return;
    lock.current = true;
    setBusy(true);
    setError("");
    let destination: ReturnType<typeof prepareReportExport> | undefined;
    try {
      const owner = user?.uid;
      if (!owner || firebaseAuth().currentUser?.uid !== owner)
        throw new Error("Sign in to generate your report.");
      const generatedAt = new Date();
      const range = reportRange(period, generatedAt, from, to, language);
      if (format === "pdf") destination = prepareReportExport(language);
      const [fetchedRecords, settings] = await Promise.all([
        adminReportRecords(reportUser, owner),
        loadReportSettings(owner),
      ]);
      if (firebaseAuth().currentUser?.uid !== owner)
        throw new Error("Account changed. Please try again.");
      const records = fetchedRecords.filter(
        (r) => !reportBatch || r.batchId === reportBatch,
      );
      if (
        !summarizeQuality(
          records,
          range,
          generatedAt,
          settings.include_non_export_quality,
        ).assessments
      )
        throw new Error("No records found");
      if (format === "csv") {
        const people = z
          .array(z.object({ uid: z.string(), name: z.string() }))
          .parse(await cloudRequest("/admin/report-users", {}, owner));
        if (firebaseAuth().currentUser?.uid !== owner)
          throw new Error("Account changed. Please try again.");
        await exportCsv(
          qualityCsv(
            records,
            Object.fromEntries(people.map((p) => [p.uid, p.name])),
            range,
            generatedAt,
            settings.include_non_export_quality,
          ),
        );
        return;
      }
      const renderReport = () =>
        qualityReportHtml(
          records,
          range,
          `${user.displayName || user.email || t("Administrator")} · ${(reportUser ? reportLabel : t("All graders")) || t("All graders")}`,
          generatedAt,
          settings,
          language,
          reportBatchName,
        );
      if (language !== "en") {
        renderReport();
        await flushTranslations(language);
        if (firebaseAuth().currentUser?.uid !== owner)
          throw new Error("Account changed. Please try again.");
      }
      await destination!.exportHtml(renderReport());
    } catch (e) {
      destination?.cancel();
      setError(errorMessage(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Card style={{ gap: 14 }}>
      <Label>Quality Report</Label>

      <View style={{ flexDirection: "row", gap: 4 }}>
        {(
          [
            ["day", "Today"],
            ["week", "Last 7 days"],
            ["month", "Last 30 days"],
            ["custom", "Custom"],
          ] as const
        ).map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: period === value, disabled: busy }}
            disabled={busy}
            onPress={() => setPeriod(value)}
            style={{
              flex: 1,
              minWidth: 0,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 2,
              paddingVertical: 11,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: theme.line,
              backgroundColor: period === value ? theme.primary : theme.paper,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                textAlign: "center",
                color: period === value ? "white" : theme.primary,
              }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {period === "custom" && (
        <View style={{ gap: 10 }}>
          {(
            [
              ["Start date", from, setFrom],
              ["End date", to, setTo],
            ] as const
          ).map(([label, value, setValue]) => (
            <View key={label} style={{ gap: 5 }}>
              <Body>{label}</Body>
              <TextInput
                accessibilityLabel={label}
                placeholder="YYYY-MM-DD"
                value={value}
                onChangeText={(text) => {
                  setValue(formatReportDateInput(text, value));
                  setError("");
                }}
                keyboardType="number-pad"
                editable={!busy}
                autoCorrect={false}
                maxLength={10}
                style={{
                  borderWidth: 1,
                  borderColor: theme.line,
                  borderRadius: 10,
                  padding: 12,
                  color: theme.ink,
                  fontFamily: "Poppins_400Regular",
                }}
              />
            </View>
          ))}
        </View>
      )}
      {!!error && <WarningMessage text={error} error />}
      {loading || unavailable || !settings ? null : reportMessage ? (
        <Text style={{ textAlign: "center", color: theme.muted, width: "100%" }}>
          {reportMessage}
        </Text>
      ) : (
        <>
          <Button
            title="Generate PDF report"
            icon="history"
            busy={busy}
            disabled={busy}
            onPress={() => void generate()}
          />
          <Button
            title="Export CSV"
            secondary
            busy={busy}
            disabled={busy}
            onPress={() => void generate("csv")}
          />
        </>
      )}
      {!loading &&
        !unavailable &&
        settings &&
        !reportMessage &&
        Platform.OS === "web" && (
          <Text style={{ textAlign: "center", color: theme.muted }}>
            Choose Save as PDF in the print window.
          </Text>
        )}
    </Card>
  );
}
