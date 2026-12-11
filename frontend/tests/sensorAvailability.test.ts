import { expect, it } from "vitest";
import type { SensorSnapshot } from "../src/types/sensor";
import { hasLiveSensorReading } from "../src/utils/sensorAvailability";
const now = Date.now();
const sensor: SensorSnapshot = {
  state: "connected",
  isMock: false,
  device: { id: "one", name: "Sensor" },
  devices: [],
  moisturePercent: null,
  medianAdc: 1800,
  updatedAt: new Date(now).toISOString(),
  error: null,
};
it("requires fresh telemetry instead of just a remembered connected state", () => {
  expect(hasLiveSensorReading(sensor, now)).toBe(true);
  for (const change of [
    { stale: true },
    { error: "offline" },
    { device: null },
    { medianAdc: null },
    { updatedAt: null },
    { updatedAt: "invalid" },
    { updatedAt: new Date(now - 31000).toISOString() },
    { state: "disconnected" as const },
  ])
    expect(hasLiveSensorReading({ ...sensor, ...change }, now)).toBe(false);
});
it("treats fresh untouched readings as a live device, not a moisture pass", () => {
  expect(
    hasLiveSensorReading({ ...sensor, medianAdc: 2950, provisionalStatus: null }, now),
  ).toBe(true);
});
