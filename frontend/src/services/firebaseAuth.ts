import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { firebaseConfig, firebaseConfigured } from "../config/firebase";

/** Initialize or reuse Firebase authentication with the platform's persistence support. */
export function firebaseAuth(): Auth {
  if (!firebaseConfigured)
    throw new Error("Login setup required. Please try again later.");
  return getAuth(getApps().length ? getApp() : initializeApp(firebaseConfig));
}
