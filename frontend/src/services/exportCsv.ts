import * as Sharing from "expo-sharing";
import {
  cacheDirectory,
  writeAsStringAsync,
  deleteAsync,
  EncodingType,
} from "expo-file-system/legacy";
import { randomUUID } from "expo-crypto";

/** Share a temporary CSV on mobile and remove the generated file afterward. */
export async function exportCsv(csv: string) {
  if (!cacheDirectory || !(await Sharing.isAvailableAsync()))
    throw new Error("CSV sharing is unavailable on this device.");
  const uri = `${cacheDirectory}CinnAI-assessments-${randomUUID()}.csv`;
  try {
    await writeAsStringAsync(uri, csv, { encoding: EncodingType.UTF8 });
    await Sharing.shareAsync(uri, {
      mimeType: "text/csv",
      UTI: "public.comma-separated-values-text",
    });
  } finally {
    await deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}
