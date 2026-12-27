"use client";

import { useState } from "react";
import { getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  inMemoryPersistence,
  initializeAuth,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { api } from "./api";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export default function GoogleSignIn({
  complete,
  onError,
}: {
  complete: (token: string) => Promise<void>;
  onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const configured = Object.values(config).every(Boolean);

  async function signIn() {
    setBusy(true);
    onError("");
    try {
      const app =
        getApps().find((app) => app.name === "member-login") ||
        initializeApp(config, "member-login");
      const auth = initializeAuth(app, {
        persistence: inMemoryPersistence,
        popupRedirectResolver: browserPopupRedirectResolver,
      });
      const result = await signInWithPopup(auth, new GoogleAuthProvider());
      try {
        const { token } = await api<{ token: string }>(
          "/login/google",
          "POST",
          {
            idToken: await result.user.getIdToken(),
            zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          },
        );
        await complete(token);
      } finally {
        await signOut(auth);
      }
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (
        code !== "auth/popup-closed-by-user" &&
        code !== "auth/cancelled-popup-request"
      )
        onError(
          e instanceof Error ? e.message : "Google sign-in failed. Try again.",
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="foot">
      <button
        type="button"
        className="secondary"
        disabled={!configured || busy}
        aria-describedby={configured ? undefined : "google-setup"}
        onClick={signIn}
      >
        {busy ? "Signing in…" : "Continue with Google"}
      </button>
      {!configured && (
        <small id="google-setup">Google sign-in is not configured yet.</small>
      )}
    </div>
  );
}
