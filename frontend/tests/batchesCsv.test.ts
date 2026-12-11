import { expect, it } from "vitest";
import { GradingResultSchema } from "../src/types/grading";
import { createMockResult } from "../src/services/mockGrading";
import { filterHistory } from "../src/utils/historySummary";
import { csvCell, qualityCsv } from "../src/services/qualityCsv";
import { selectQualityRecords, summarizeQuality } from "../src/services/qualityReport";

const now = new Date("2026-12-10T12:00:00Z");
const range = {
  start: new Date("2026-12-10T00:00:00Z"),
  end: new Date("2026-12-11T00:00:00Z"),
  label: "Today",
};
const record = () => ({
  ...createMockResult(
    { imageUri: "", moisturePercent: null, scenario: "accepted" },
    "7d99e15a-8743-4e3d-903c-d3c6952191bb",
    "2026-12-10T08:00:00Z",
  ),
  isMock: false,
  source: "api" as const,
  batchId: "Batch-01",
  moistureStatus: "PASS" as const,
  moistureRawAdc: 1750,
  userUid: "alice",
  recordId: "sample-01",
});

it("retains batch labels, supports old records and bounds their length", () => {
  expect(GradingResultSchema.parse({ ...record(), batchId: " B1 " }).batchId).toBe(
    "B1",
  );
  expect(
    GradingResultSchema.parse({ ...record(), batchId: undefined }).batchId,
  ).toBeUndefined();
  expect(() =>
    GradingResultSchema.parse({ ...record(), batchId: "a".repeat(81) }),
  ).toThrow();
  expect(() => GradingResultSchema.parse({ ...record(), batchId: "a\nb" })).toThrow();
  expect(filterHistory([record()], "batch-01", "All Grades")).toHaveLength(1);
});
it.each(["=HYPERLINK(1)", " +SUM(1)", "-1+1", "@SUM(1)", "\t=1"])(
  "neutralizes CSV formula %s",
  (value) => {
    expect(csvCell(value).startsWith("\"'")).toBe(true);
  },
);
it("quotes delimiters and line breaks and preserves multilingual names", () => {
  expect(csvCell('a,"b"\nc')).toBe('"a,""b""\nc"');
  const csv = qualityCsv([record()], { alice: "යෂ්නික්" }, range, now, true);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain("යෂ්නික්");
  expect(csv).toContain('"Batch-01"');
  expect(csv).toContain('"sample-01"');
  expect(csv).toContain('"Comply"');
  expect(csv).not.toContain("1750");
});
it("uses the same eligibility and date rules for CSV and PDF summaries", () => {
  const rows = [
    record(),
    { ...record(), id: "other", moistureStatus: "FAIL" as const },
    { ...record(), id: "old", timestamp: "2026-12-01T00:00:00Z" },
  ];
  const selected = selectQualityRecords(rows, range, now, false);
  expect(selected).toHaveLength(1);
  expect(summarizeQuality(rows, range, now, false).assessments).toBe(selected.length);
  expect(qualityCsv(rows, {}, range, now, false).split("\r\n")).toHaveLength(3);
});
