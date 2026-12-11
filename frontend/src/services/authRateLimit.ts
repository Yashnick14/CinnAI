export type AuthAction = "login" | "signup" | "reset" | "google";
const policies: Record<AuthAction, { limit: number; windowMs: number; gapMs: number }> =
  {
    // Login: at most 5 attempts per 60 seconds, with a minimum 2-second gap.
    login: { limit: 5, windowMs: 60_000, gapMs: 2000 },
    // Signup: at most 3 attempts per 10 minutes, with a minimum 10-second gap.
    signup: { limit: 3, windowMs: 600_000, gapMs: 10_000 },
    // Password reset: at most 3 attempts per 15 minutes, at least 60 seconds apart.
    reset: { limit: 3, windowMs: 900_000, gapMs: 60_000 },
    // Google sign-in: at most 5 attempts per minute, at least 2 seconds apart.
    google: { limit: 5, windowMs: 60_000, gapMs: 2000 },
  };
export class AuthRateLimitError extends Error {
  constructor(seconds: number) {
    super(`Too many attempts. Please wait ${seconds} seconds before trying again.`);
  }
}
/** Session-wide request throttling; Firebase remains the server-side abuse boundary.
 * No email addresses, passwords or tokens are stored here. Route changes do not reset it.
 */
export function createAuthRateLimiter(clock = Date.now) {
  const attempts = new Map<AuthAction, number[]>();
  let providerBlockedUntil = 0;
  return {
    reserve(action: AuthAction) {
      const now = clock();
      const policy = policies[action];
      const recent = (attempts.get(action) ?? []).filter(
        (at) => now - at < policy.windowMs,
      );
      const until = Math.max(
        providerBlockedUntil,
        recent.length ? recent[recent.length - 1]! + policy.gapMs : 0,
        recent.length >= policy.limit ? recent[0]! + policy.windowMs : 0,
      );
      if (until > now) throw new AuthRateLimitError(Math.ceil((until - now) / 1000));
      attempts.set(action, [...recent, now]);
    },
    providerLimited() {
      // A provider rate-limit response blocks all auth actions locally for 60 seconds.
      providerBlockedUntil = Math.max(providerBlockedUntil, clock() + 60_000);
    },
  };
}
export const authRateLimiter = createAuthRateLimiter();
