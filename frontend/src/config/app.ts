export const APP = {
  title: "Intelligent Hybrid Grading System for Ceylon Cinnamon",
  shortName: "Cinnamon",
  subtitle: "Visual evidence. Physical measurement. Clear assessment.",
  version: "0.1.0",
  historyKey: "@cinnamon/history/v1",
  // General sensor defaults: 30-second freshness window and 8-second operation timeout.
  sensorFreshnessMs: 30_000,
  sensorTimeoutMs: 8_000,
} as const;
