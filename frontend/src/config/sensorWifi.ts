export const SENSOR_WIFI = {
  baseUrl: (process.env.EXPO_PUBLIC_SENSOR_WIFI_URL ?? "").replace(/\/+$/, ""),
  // Poll every 2 seconds; timeout after 5 seconds; reject samples older than 10 seconds.
  pollMs: 2000,
  timeoutMs: 5000,
  maxSampleAgeMs: 10000,
} as const;
