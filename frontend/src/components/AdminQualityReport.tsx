import { listBatches, type Batch } from "../services/batches";
import { BatchSelect } from "./BatchSelect";
import { Pressable } from "./LocalizedNative";
import { loadReportSettings, type ReportSettings } from "../services/reportSettings";
import { useCallback, useState } from "react";
import { View, ScrollView } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { z } from "zod";
import { useAuth } from "../context/AuthContext";
import { cloudRequest } from "../services/cloudApi";
import { adminReportRecords } from "../services/adminReports";
import type { GradingResult } from "../types/grading";
import { QualityReportExport } from "./QualityReportExport";
import { Text } from "./AppText";
import { WarningMessage, Button } from "./ui";
import { theme } from "../config/theme";

/** Keep admin reporting in History and fail closed on sign-out or permission errors. */
export type AdminHistoryData = {
  owner: string;
  records: Awaited<ReturnType<typeof adminReportRecords>>;
  names: Record<string, string>;
  batches: Batch[];
};
export function AdminQualityReport({
  onHistory,
  refreshKey = 0,
}: {
  onHistory: (data: AdminHistoryData | null) => void;
  refreshKey?: number;
}) {
  const { user } = useAuth();
  const [authorized, setAuthorized] = useState<string | null>(null);
  const [users, setUsers] = useState<{ uid: string; name: string }[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState("");
  const [selected, setSelected] = useState("");
  const [settings, setSettings] = useState<ReportSettings | null>(null);
  const [records, setRecords] = useState<GradingResult[]>([]);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const owner = user?.uid;
      onHistory(null);
      setAuthorized(null);
      setLoading(true);
      setError("");
      setRecords([]);
      setSettings(null);
      if (owner)
        void (async () => {
          try {
            const permission = z
              .object({ can_generate_reports: z.boolean() })
              .parse(await cloudRequest("/permissions", {}, owner));
            if (!permission.can_generate_reports || !active) return;
            setAuthorized(owner);
            const people = z
              .array(z.object({ uid: z.string(), name: z.string() }))
              .parse(await cloudRequest("/admin/report-users", {}, owner));
            const names = Object.fromEntries(
              people.map((person, index) => [
                person.uid,
                person.name.trim() &&
                person.name !== person.uid &&
                person.name !== "Name not available"
                  ? person.name
                  : `Grader ${index + 1}`,
              ]),
            );
            const [allRows, savedSettings, batchRows] = await Promise.all([
              adminReportRecords(selected, owner),
              loadReportSettings(owner),
              listBatches(owner),
            ]);
            if (active) {
              const batch = batchRows.some((b) => b.id === selectedBatch)
                ? selectedBatch
                : "";
              setSelectedBatch(batch);
              setBatches(batchRows);
              const rows = allRows.filter((r) => !batch || r.batchId === batch);
              setUsers(
                people.map((person) => ({
                  ...person,
                  name: names[person.uid] ?? "Name not available",
                })),
              );
              onHistory({ owner, records: rows, names, batches: batchRows });
              setRecords(rows);
              setSettings(savedSettings);
              setAuthorized(owner);
            }
          } catch {
            if (active) setError("Could not load grader records. Please retry.");
          } finally {
            if (active) setLoading(false);
          }
        })();
      return () => {
        active = false;
      };
    }, [user?.uid, selected, selectedBatch, onHistory, retry, refreshKey]),
  );
  if (!user || authorized !== user.uid) return null;
  return (
    <View style={{ gap: 12 }}>
      {!!error && (
        <>
          <WarningMessage text={error} error />
          <Button title="Retry" onPress={() => setRetry((value) => value + 1)} />
        </>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {[{ uid: "", name: "All graders" }, ...users].map((person) => (
          <Pressable
            key={person.uid}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === person.uid }}
            onPress={() => setSelected(person.uid)}
            style={{
              padding: 10,
              borderRadius: 16,
              backgroundColor: selected === person.uid ? theme.primary : theme.paper,
            }}
          >
            <Text
              translate={!person.uid}
              style={{ color: selected === person.uid ? "white" : theme.ink }}
            >
              {person.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <BatchSelect
        batches={batches}
        value={selectedBatch}
        onChange={setSelectedBatch}
        disabled={loading}
        filter
      />
      <QualityReportExport
        records={records}
        reportBatch={selectedBatch}
        reportBatchName={batches.find((b) => b.id === selectedBatch)?.name || ""}
        settings={settings}
        loading={loading}
        unavailable={!!error}
        reportUser={selected}
        reportLabel={
          selected
            ? users.find((person) => person.uid === selected)?.name
            : "All graders"
        }
      />
    </View>
  );
}
