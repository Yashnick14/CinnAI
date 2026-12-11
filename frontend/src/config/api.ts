export const API = {
  mode: process.env.EXPO_PUBLIC_GRADING_MODE === "api" ? "api" : "mock",
  baseUrl: (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, ""),
  // Allow Azure scale-to-zero startup before inference. Validation allows twice this.
  // Default request timeout: 90 seconds (90,000 ms); validation may use 180 seconds.
  timeoutMs: 90_000,
} as const;
