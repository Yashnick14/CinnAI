import type { GradingResult } from "../types/grading";
import { selectQualityRecords, type ReportRange } from "./qualityReport";
import { ADC_UNTOUCHED_THRESHOLD } from "../config/ble";

/** Quote CSV cells and neutralize spreadsheet formulas, including whitespace prefixes. */
export function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);
  if (/^[\s\uFEFF]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

/** Export authorized records using the same date/compliance rules as the PDF. */
export function qualityCsv(
  records: (GradingResult & { recordId?: string; userUid?: string })[],
  names: Record<string, string>,
  range: ReportRange,
  generatedAt: Date,
  includeNonExport: boolean,
) {
  const rows: unknown[][] = [
    [
      "Sample ID",
      "Date/time (UTC)",
      "Batch",
      "Grader",
      "Grade",
      "Diameter (mm)",
      "Moisture compliance",
      "Manual review",
      "Status",
    ],
  ];
  for (const record of selectQualityRecords(
    records,
    range,
    generatedAt,
    includeNonExport,
  )) {
    const item = record as GradingResult & { recordId?: string; userUid?: string };
    const validMoisture =
      record.moistureRawAdc != null &&
      record.moistureRawAdc >= 0 &&
      record.moistureRawAdc < ADC_UNTOUCHED_THRESHOLD;
    rows.push([
      item.recordId || record.id,
      record.timestamp,
      record.batchName || record.batchId || "",
      names[item.userUid || ""] || "Name not available",
      record.finalGrade || "Unassigned",
      record.diameterMm,
      validMoisture && record.moistureStatus !== "UNAVAILABLE"
        ? record.moistureStatus === "PASS"
          ? "Comply"
          : "Non-comply"
        : "Unavailable",
      record.manualReview ? "Yes" : "No",
      record.finalStatus,
    ]);
  }
  // UTF-8 BOM enables Sinhala and Tamil names in spreadsheet applications.
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
