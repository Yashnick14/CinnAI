import { API } from "../config/api";
import { firebaseAuth } from "./firebaseAuth";

export const CLOUD_ENABLED = process.env.EXPO_PUBLIC_CLOUD_STORAGE_ENABLED === "true";

/** Return the currently authenticated Firebase user ID, or null when signed out. */
export function cloudUid() {
  return firebaseAuth().currentUser?.uid ?? null;
}

/** Send an authenticated cloud API request with timeout and account-change protection. */
export async function cloudRequest(
  path: string,
  init: RequestInit = {},
  owner = cloudUid(),
) {
  const user = firebaseAuth().currentUser;
  if (!user || !owner || user.uid !== owner)
    throw new Error("Login required. Please sign in to continue.");
  const controller = new AbortController();

  /** Propagate cancellation to the in-flight operation. */
  const abort = () => controller.abort();
  init.signal?.addEventListener("abort", abort, { once: true });
  if (init.signal?.aborted) abort();
  const timer = setTimeout(abort, API.timeoutMs);
  try {
    const token = await user.getIdToken();
    if (cloudUid() !== owner) throw new Error("Account changed. Please retry.");
    const response = await fetch(`${API.baseUrl}/cloud${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...init.headers,
        Authorization: `Bearer ${token}`,
      },
    });
    if (cloudUid() !== owner) throw new Error("Account changed. Please retry.");
    if (!response.ok && path === "/admin/report-settings") {
      const messages: Record<number, string> = {
        401: "Sign in again to save report settings.",
        403: "Report settings require an administrator account.",
        413: "Choose a PNG or JPEG logo of 10 MB or smaller.",
        422: "Could not save report settings. Check the logo and entered details.",
        503: "Report settings storage is unavailable. Please retry shortly.",
      };
      throw new Error(
        messages[response.status] ?? "Could not save report settings. Please retry.",
      );
    }
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? "Sign in again to continue."
          : response.status === 503
            ? "This service is unavailable right now. Please try again later."
            : response.status === 400
              ? "Pairing code is invalid or expired."
              : "Could not complete your request. Please try again.",
      );
    return (await response.json()) as unknown;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener("abort", abort);
  }
}
