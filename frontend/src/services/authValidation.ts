import { AuthRateLimitError } from "./authRateLimit";
/** Validate authentication form inputs before submitting them to Firebase. */
export function validateCredentials(
  email: string,
  password: string,
  registration = false,
  name = "",
  confirmation = "",
) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    return "Enter a valid email address.";
  if (!password) return "Enter your password.";
  if (registration && !name.trim()) return "Enter your name.";
  if (registration && password.length < 8)
    return "Use at least 8 characters for your password.";
  if (registration && password !== confirmation) return "Passwords do not match.";
  return null;
}

/** Translate authentication failures into user-facing messages. */
export function authError(error: unknown): string {
  if (error instanceof AuthRateLimitError) return error.message;
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/quota-exceeded": "Unable to send an email right now. Please try again later.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/email-already-in-use": "An account already uses this email. Try signing in.",
    "auth/weak-password": "Choose a stronger password that meets your account policy.",
    "auth/password-does-not-meet-requirements":
      "Choose a stronger password that meets your account policy.",
    "auth/network-request-failed":
      "Cannot connect. Check your internet connection and try again.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
    "auth/popup-closed-by-user": "Google sign-in was cancelled.",
    "auth/popup-blocked": "Allow pop-ups for this site, then try again.",
    "auth/unauthorized-domain":
      "Login is unavailable right now. Please try again later.",
    "auth/operation-not-allowed":
      "Login is unavailable right now. Please try again later.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/configuration-not-found": "Login setup required. Please try again later.",
    "auth/invalid-api-key": "Login setup required. Please try again later.",
  };
  return (code && messages[code]) || "Unable to complete sign-in. Please try again.";
}
