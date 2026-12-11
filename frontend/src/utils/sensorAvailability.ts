import type { SensorSnapshot } from "../types/sensor";
import { BLE } from "../config/ble";

/** A remembered connection is live only while valid telemetry is fresh. */
export function hasLiveSensorReading(sensor: SensorSnapshot, now = Date.now()) {
  if (sensor.state !== "connected" || !sensor.device || sensor.error || sensor.stale)
    return false;
  const age = sensor.updatedAt ? now - Date.parse(sensor.updatedAt) : NaN;
  if (!Number.isFinite(age) || age < -1000 || age > BLE.readingFreshnessMs)
    return false;
  const value = sensor.isMock ? sensor.moisturePercent : sensor.medianAdc;
  return (
    value != null &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= (sensor.isMock ? 100 : 4095)
  );
}
