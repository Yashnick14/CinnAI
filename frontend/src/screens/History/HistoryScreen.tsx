import { ActionDialog } from "../../components/ActionDialog";
import { RecordBatchAssignment } from "../../components/RecordBatchAssignment";
import { Pressable, ActivityIndicator } from "../../components/LocalizedNative";
import { TextInput } from "../../components/LocalizedInput";
import { useAuth } from "../../context/AuthContext";
import {
  AdminQualityReport,
  type AdminHistoryData,
} from "../../components/AdminQualityReport";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "../../components/AppText";
import { useFocusEffect } from "@react-navigation/native";
import { history } from "../../storage/history";
import type { GradingResult } from "../../types/grading";
import type { ScreenProps } from "../../types/navigation";
import {
  Body,
  Button,
  Card,
  Heading,
  Label,
  Page,
  WarningMessage,
} from "../../components/ui";
import { Icon } from "../../components/Icon";
import { HistoryRow } from "../../components/HistoryRow";
import { errorMessage, percent } from "../../utils/format";
import { filterHistory, summarize } from "../../utils/historySummary";
import { SUPPORTED_GRADES } from "../../config/grading";
import { theme } from "../../config/theme";

/** List the current user's saved assessments with filtering and deletion actions. */
export function HistoryScreen({ navigation }: ScreenProps<"History">) {
  const { user } = useAuth();
  const [adminHistory, setAdminHistory] = useState<AdminHistoryData | null>(null);
  const adminView = adminHistory?.owner === user?.uid ? adminHistory : null;
  const [adminRefresh, setAdminRefresh] = useState(0);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const recordsRevision = useRef(0);
  const [undo, setUndo] = useState<{ id: string; owner: string; until: number } | null>(
    null,
  );
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(
      () => {
        setUndo(null);
        setConfirmUndo(false);
      },
      Math.max(0, undo.until - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [undo]);
  useEffect(() => {
    setUndo(null);
    setDeleting(null);
    setConfirmUndo(false);
  }, [user?.uid]);

  async function undoDelete() {
    if (
      actionLock.current ||
      !undo ||
      undo.owner !== user?.uid ||
      Date.now() >= undo.until
    )
      return;
    actionLock.current = true;
    recordsRevision.current += 1;
    setBusy(true);
    try {
      const restored = await history.restore(undo.id);
      setRecords((rows) =>
        [restored, ...rows.filter((r) => r.id !== restored.id)].sort(
          (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
        ),
      );
      setUndo(null);
      setConfirmUndo(false);
      setError("");
    } catch {
      setError("Could not restore the record. The undo period may have expired.");
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }

  /** Delete the selected history record through the repository and refresh the view. */
  async function removeRecord(id: string) {
    if (actionLock.current || !user) return;
    actionLock.current = true;
    recordsRevision.current += 1;
    const owner = user.uid;
    // Show Undo for at most 10 seconds; the backend independently enforces expiry.
    const until = Date.now() + 10_000;
    setBusy(true);
    try {
      await history.remove(id);
      setUndo({ id, owner, until });
      setRecords((rows) => rows.filter((r) => r.id !== id));
      setDeleting(null);
      setError("");
    } catch {
      setError("Could not delete the record. Please try again.");
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }
  const [records, setRecords] = useState<GradingResult[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All Grades");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const revision = recordsRevision.current;
      setLoading(true);
      history
        .list()
        .then((r) => {
          if (active && revision === recordsRevision.current) {
            setRecords(r);
            setError("");
          }
        })
        .catch((e) => {
          if (active) setError(errorMessage(e));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [retry, user?.uid]),
  );
  const displayed = adminView ? adminView.records : records;
  const visible = filterHistory(displayed, search, filter);
  const summary = summarize(visible);
  return (
    <Page>
      <Heading
        title="Grading History"
        subtitle={adminView ? "All Records" : "Your saved assessments"}
      />
      <AdminQualityReport onHistory={setAdminHistory} refreshKey={adminRefresh} />
      {undo && undo.owner === user?.uid && (
        <Card style={{ gap: 8 }}>
          <Body>Assessment deleted.</Body>
          <Button
            title="Undo deletion"
            secondary
            busy={busy}
            onPress={() => setConfirmUndo(true)}
          />
        </Card>
      )}

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 9,
          paddingHorizontal: 12,
          backgroundColor: theme.paper,
          borderWidth: 1,
          borderColor: theme.line,
          borderRadius: 10,
        }}
      >
        <Icon name="search" size={16} />
        <TextInput
          accessibilityLabel="Search grading history"
          placeholder="Search batches, grades or status…"
          placeholderTextColor={theme.muted}
          value={search}
          onChangeText={setSearch}
          style={{ flex: 1, minHeight: 44, color: theme.ink, fontSize: 12 }}
        />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 7 }}
      >
        {["All Grades", "Today", ...SUPPORTED_GRADES].map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === value }}
            onPress={() => setFilter(value)}
            style={{
              borderWidth: 1,
              borderColor: filter === value ? theme.primary : theme.line,
              backgroundColor: filter === value ? theme.primary : theme.paper,
              borderRadius: 18,
              paddingVertical: 10,
              paddingHorizontal: 13,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                color: filter === value ? "#FFF" : theme.muted,
                fontWeight: filter === value ? "700" : "400",
              }}
            >
              {value}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: 8,
          backgroundColor: theme.cream,
          borderRadius: 8,
          padding: 12,
          borderWidth: 1,
          borderColor: theme.line,
        }}
      >
        <Text style={{ color: theme.primary, fontSize: 11, fontWeight: "700" }}>
          {summary.count} Saved {summary.count === 1 ? "Sample" : "Samples"}
        </Text>
        <Text style={{ color: theme.ink, fontSize: 10 }}>
          Avg visual:{" "}
          {summary.averageConfidence === null
            ? "—"
            : percent(summary.averageConfidence)}
        </Text>
      </View>
      {loading && <ActivityIndicator color={theme.primary} />}
      {error && (
        <>
          <WarningMessage text={error} error />
          <Button title="Retry History" onPress={() => setRetry((r) => r + 1)} />
        </>
      )}
      {!loading && !error && displayed.length === 0 && (
        <Card>
          <Label>No saved results yet</Label>
          <Body>
            Complete an assessment and select Save Result to start your register.
          </Body>
          <Button
            title="New Grading"
            onPress={() => navigation.navigate("Preparation")}
          />
        </Card>
      )}
      {!loading && displayed.length > 0 && visible.length === 0 && (
        <Body>No records match this search and filter.</Body>
      )}
      {visible.map((r) => (
        <View key={r.id} style={{ gap: 8 }}>
          {adminView && (
            <Body translate={false}>
              {
                adminView.names[
                  adminView.records.find((item) => item.id === r.id)!.userUid
                ]
              }
            </Body>
          )}
          <HistoryRow
            onDelete={adminView ? undefined : () => setDeleting(r.id)}
            deleteDisabled={busy}
            result={
              adminView
                ? {
                    ...r,
                    id: adminView.records.find((item) => item.id === r.id)!.recordId,
                  }
                : r
            }
            onPress={() => {
              const item = adminView?.records.find((item) => item.id === r.id);
              navigation.navigate(
                "HistoryDetail",
                item ? { id: item.recordId, ownerUid: item.userUid } : { id: r.id },
              );
            }}
          />
          {adminView && (
            <RecordBatchAssignment
              ownerUid={adminView.records.find((item) => item.id === r.id)!.userUid}
              recordId={adminView.records.find((item) => item.id === r.id)!.recordId}
              value={r.batchId || ""}
              batches={adminView.batches}
              onChanged={() => setAdminRefresh((n) => n + 1)}
            />
          )}
        </View>
      ))}
      <ActionDialog
        visible={!!deleting}
        title="Delete assessment?"
        message="Delete this saved record from your history?"
        confirm="Delete Record"
        busy={busy}
        onConfirm={() => {
          if (deleting) void removeRecord(deleting);
        }}
        onCancel={() => {
          setDeleting(null);
          setError("");
        }}
      >
        {!!error && <WarningMessage text={error} error />}
      </ActionDialog>
      <ActionDialog
        visible={confirmUndo && !!undo && undo.owner === user?.uid}
        title="Undo deletion?"
        message="Restore this assessment to your history?"
        confirm="Restore assessment"
        busy={busy}
        onConfirm={() => void undoDelete()}
        onCancel={() => setConfirmUndo(false)}
      >
        {!!error && <WarningMessage text={error} error />}
      </ActionDialog>
    </Page>
  );
}
