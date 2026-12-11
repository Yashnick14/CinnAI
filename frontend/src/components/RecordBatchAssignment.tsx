import { useRef, useState } from "react";
import { View } from "react-native";
import { assignBatch, type Batch } from "../services/batches";
import { BatchSelect } from "./BatchSelect";
import { Body, WarningMessage } from "./ui";

/** Assign an existing assessment without changing its grade or ownership. */
export function RecordBatchAssignment({
  ownerUid,
  recordId,
  value,
  batches,
  onChanged,
}: {
  ownerUid: string;
  recordId: string;
  value: string;
  batches: Batch[];
  onChanged: () => void;
}) {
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
      onChanged();
    } catch {
      setError("Could not assign the batch. Please retry.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 6 }}>
      <Body>Batch</Body>
      <BatchSelect
        batches={batches}
        value={value}
        onChange={(id) => void change(id)}
        disabled={busy}
      />
      {!!error && <WarningMessage text={error} error />}
    </View>
  );
}
