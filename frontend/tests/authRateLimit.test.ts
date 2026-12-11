import { expect, it } from "vitest";
import { createAuthRateLimiter } from "../src/services/authRateLimit";
it("blocks rapid requests and limits login across repeated callers", () => {
  let now = 100000;
  const limiter = createAuthRateLimiter(() => now);
  limiter.reserve("login");
  expect(() => limiter.reserve("login")).toThrow("2 seconds");
  for (let i = 0; i < 4; i++) {
    now += 2000;
    limiter.reserve("login");
  }
  now += 2000;
  expect(() => limiter.reserve("login")).toThrow("50 seconds");
  now += 50000;
  expect(() => limiter.reserve("login")).not.toThrow();
});
it.each([
  ["signup", 10000, 600000],
  ["reset", 60000, 900000],
] as const)("limits %s requests", (action, gap, window) => {
  let now = 100000;
  const limiter = createAuthRateLimiter(() => now);
  for (let i = 0; i < 3; i++) {
    limiter.reserve(action);
    now += gap;
  }
  expect(() => limiter.reserve(action)).toThrow();
  now = 100000 + window;
  expect(() => limiter.reserve(action)).not.toThrow();
});
it("honours Firebase throttling across authentication methods", () => {
  let now = 100000;
  const limiter = createAuthRateLimiter(() => now);
  limiter.providerLimited();
  for (const action of ["login", "signup", "reset", "google"] as const)
    expect(() => limiter.reserve(action)).toThrow("60 seconds");
  now += 60000;
  expect(() => limiter.reserve("google")).not.toThrow();
});
