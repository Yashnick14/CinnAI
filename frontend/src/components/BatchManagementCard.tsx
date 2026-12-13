import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { cloudRequest, cloudUid } from "../services/cloudApi";
import { listBatches, saveBatch, deleteBatch, type Batch } from "../services/batches";
import { Body, Button, Card, Label, WarningMessage } from "./ui";
import { Text } from "./AppText";
import { TextInput } from "./LocalizedInput";
import { Icon } from "./Icon";
import { ActivityIndicator, Pressable } from "./LocalizedNative";
import { ActionDialog } from "./ActionDialog";
import { theme } from "../config/theme";

/** Batch administration is hidden until the backend confirms administrator access. */
export function BatchManagementCard() {
  const { user } = useAuth();
  const [authorized, setAuthorized] = useState<string | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState<Batch | "new" | null>(null);
  const [removing, setRemoving] = useState<Batch | null>(null);
  const [name, setName] = useState("");
  const lock = useRef(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const owner = user?.uid;
      setAuthorized(null);
      setBatches([]);
      setEditing(null);
      setRemoving(null);
      setError("");
      setLoading(true);
      if (owner)
        void (async () => {
          try {
            const permission = (await cloudRequest("/permissions", {}, owner)) as {
              can_generate_reports?: boolean;
            };
            if (!active || permission.can_generate_reports !== true) return;
            setAuthorized(owner);
            const rows = await listBatches(owner);
            if (active) setBatches(rows);
          } catch {
            if (active) setError("Could not load batches. Please retry.");
          } finally {
            if (active) setLoading(false);
          }
        })();
      return () => {
        active = false;
      };
    }, [user?.uid, retry]),
  );
  async function submit(remove = false) {
    const owner = user?.uid;
    if (lock.current || !owner || authorized !== owner) return;
    if (!remove && !name.trim()) {
      setError("Enter a batch name.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (remove && removing) await deleteBatch(removing.id, owner);
      else
        await saveBatch(
          name,
          editing && editing !== "new" ? editing.id : undefined,
          owner,
        );
      if (cloudUid() !== owner) return;
      setEditing(null);
      setRemoving(null);
      const rows = await listBatches(owner);
      if (cloudUid() === owner) setBatches(rows);
    } catch {
      if (cloudUid() === owner)
        setError("Could not save batch changes. Check the name and try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!user || authorized !== user.uid) return null;
  return (
    <Card style={{ gap: 14 }}>
      <Label>Batch Management</Label>
      {loading ? (
        <ActivityIndicator color={theme.primary} />
      ) : (
        <>
          <Button
            title="Create batch"
            disabled={busy}
            onPress={() => {
              setEditing("new");
              setName("");
              setError("");
            }}
          />
          {!batches.length && <Body>No batches created yet.</Body>}
          {batches.map((batch) => (
            <View
              key={batch.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingVertical: 6,
                borderBottomWidth: 1,
                borderBottomColor: theme.line,
              }}
            >
              <Text
                translate={false}
                style={{
                  flex: 1,
                  minWidth: 0,
                  color: theme.ink,
                  fontSize: theme.bodyFontSize,
                  fontWeight: "600",
                }}
              >
                {batch.name}
              </Text>
              {(["edit", "trash"] as const).map((action) => (
                <Pressable
                  key={action}
                  accessibilityRole="button"
                  accessibilityLabel={action === "edit" ? "Edit batch" : "Delete batch"}
                  translateHint={false}
                  accessibilityHint={batch.name}
                  disabled={busy}
                  onPress={() => {
                    setError("");
                    if (action === "edit") {
                      setEditing(batch);
                      setName(batch.name);
                    } else setRemoving(batch);
                  }}
                  style={({ pressed }) => ({
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 12,
                    backgroundColor: action === "edit" ? theme.cream : theme.dangerBg,
                    opacity: busy || pressed ? 0.55 : 1,
                  })}
                >
                  <Icon
                    name={action}
                    size={19}
                    color={action === "edit" ? theme.primary : theme.danger}
                  />
                </Pressable>
              ))}
            </View>
          ))}
        </>
      )}
      {!!error && !editing && !removing && (
        <>
          <WarningMessage text={error} error />
          <Button title="Retry" secondary onPress={() => setRetry((n) => n + 1)} />
        </>
      )}
      <ActionDialog
        visible={!!editing}
        title={editing === "new" ? "Create batch" : "Edit batch"}
        confirm="Save batch"
        busy={busy}
        onConfirm={() => void submit()}
        onCancel={() => {
          setEditing(null);
          setError("");
        }}
      >
        <TextInput
          accessibilityLabel="Batch name"
          placeholder="Batch name"
          value={name}
          onChangeText={setName}
          maxLength={80}
          editable={!busy}
          style={{
            borderWidth: 1,
            borderColor: theme.line,
            borderRadius: 12,
            padding: 12,
            color: theme.ink,
          }}
        />
        {!!error && <WarningMessage text={error} error />}
      </ActionDialog>
      <ActionDialog
        visible={!!removing}
        title="Delete batch?"
        message="Assessments will be kept and removed from this batch."
        confirm="Delete batch"
        busy={busy}
        onConfirm={() => void submit(true)}
        onCancel={() => {
          setRemoving(null);
          setError("");
        }}
      >
        <Text translate={false}>{removing?.name}</Text>
        {!!error && <WarningMessage text={error} error />}
      </ActionDialog>
    </Card>
  );
}
