import { useRef, useState } from "react";
import { ScrollView } from "react-native";
import { assignBatch, type Batch } from "../services/batches";
import { Pressable, ActivityIndicator } from "./LocalizedNative";
import { Text } from "./AppText";
import { Icon } from "./Icon";
import { theme } from "../config/theme";
import { Body, Button, Label, WarningMessage } from "./ui";

export type AssignmentProps = {
  ownerUid: string;
  recordId: string;
  value: string;
  batches: Batch[];
  onChanged: () => void;
  onClose: () => void;
};

/** Use the record menu's existing modal so iOS never stacks two dialogs. */
export function RecordBatchAssignment({
  ownerUid,
  recordId,
  value,
  batches,
  onChanged,
  onClose,
}: AssignmentProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function change(id: string) {
    if (lock.current || value === id) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await assignBatch(ownerUid, recordId, id);
      onClose();
      onChanged();
    } catch {
      setError("Could not assign the batch. Please retry.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <Label>Assign batch</Label>
      {!batches.length && <Body>No batches created yet.</Body>}
      <ScrollView style={{ marginVertical: 12 }} keyboardShouldPersistTaps="handled">
        {[...(value ? [{ id: "", name: "Unassigned" }] : []), ...batches].map(
          (batch) => (
            <Pressable
              key={batch.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: value === batch.id, disabled: busy }}
              disabled={busy}
              onPress={() => void change(batch.id)}
              style={({ pressed }) => ({
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                minHeight: 48,
                padding: 12,
                borderRadius: 10,
                backgroundColor:
                  pressed || value === batch.id ? theme.cream : theme.paper,
              })}
            >
              <Text
                translate={!batch.id}
                style={{
                  flex: 1,
                  color: value === batch.id ? theme.primary : theme.ink,
                }}
              >
                {batch.name}
              </Text>
              {value === batch.id && (
                <Icon name="check" color={theme.primary} size={18} />
              )}
            </Pressable>
          ),
        )}
      </ScrollView>
      {busy && <ActivityIndicator color={theme.primary} />}
      {!!error && <WarningMessage text={error} error />}
      <Button title="Cancel" secondary disabled={busy} onPress={onClose} />
    </>
  );
}
