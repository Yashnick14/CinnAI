// Empirical screening only; not a calibrated 14% moisture conversion.
// ADC below 1711 fails; 1711 through 2849 passes the empirical contact screening.
export const ADC_THRESHOLD = 1711;
// ADC 2850 or higher is untouched and must not count as a valid moisture reading.
export const ADC_UNTOUCHED_THRESHOLD = 2850;

/** Classify contact-screened ADC without estimating a moisture percentage. */
export function adcScreeningStatus(adc: number): "PASS" | "FAIL" | null {
  return adc >= ADC_UNTOUCHED_THRESHOLD ? null : adc >= ADC_THRESHOLD ? "PASS" : "FAIL";
}
export const BLE = {
  mode:
    process.env.EXPO_PUBLIC_SENSOR_MODE === "cloud"
      ? "cloud"
      : process.env.EXPO_PUBLIC_SENSOR_MODE === "wifi"
        ? "wifi"
        : process.env.EXPO_PUBLIC_SENSOR_MODE === "real"
          ? "real"
          : "mock",
  serviceUuid: "7f510001-8c3d-4b89-a9e7-71c3a0000001",
  moistureCharacteristicUuid: "7f510002-8c3d-4b89-a9e7-71c3a0000001",
  expectedDeviceName: "CinnamonGradingSensor",
  // Scan/connect: 10 seconds each; state wait: 5 seconds; 12-bit ADC: 0-4095; freshness: 30 seconds.
  scanTimeoutMs: 10000,
  connectTimeoutMs: 10000,
  stateTimeoutMs: 5000,
  adcMax: 4095,
  readingFreshnessMs: 30000,
} as const;
