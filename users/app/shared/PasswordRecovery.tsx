"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "./PortalShell";

export default function PasswordRecovery({
  portal,
  reset,
  base,
}: {
  portal: "users" | "gym" | "admin";
  reset: boolean;
  base: string;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const signIn = portal !== "users" ? "/overview" : "/today?auth=signin";

  useEffect(() => {
    function openLink() {
      setDone(false);
      setError("");
    }
    window.addEventListener("hashchange", openLink);
    return () => window.removeEventListener("hashchange", openLink);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    const token = window.location.hash.slice(1);
    setError("");
    if (reset && !/^[a-f0-9]{64}$/.test(token)) {
      setError(
        "Open the complete link from your reset email, or request a new link.",
      );
      return;
    }
    if (reset && password !== form.get("confirm")) {
      setError("The passwords must match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        base + (reset ? "/reset-password" : "/forgot-password"),
        {
          method: "POST",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            "X-Streakbar-Portal": portal,
          },
          body: JSON.stringify(
            reset ? { token, password } : { email: form.get("email") },
          ),
        },
      );
      if (!response.ok)
        throw Error((await response.json()).error || "Please try again.");
      if (reset)
        window.history.replaceState(null, "", window.location.pathname);
      setDone(true);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to reach StreakBar. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth auth-shell">
      <div className="authPhoto auth-visual">
        <div className="auth-visual-top">
          <Logo />
          <span className="auth-portal-badge">
            <i />
            {portal === "admin" ? "Admin portal" : portal === "gym" ? "Gym portal" : "Member workspace"}
          </span>
        </div>

        <div className="auth-visual-copy">
          <p className="auth-visual-eyebrow">Account recovery</p>
          <h2>
            Get back on the <em>floor.</em>
          </h2>
          <p className="auth-visual-sub">
            {reset
              ? "Choose a strong new password to secure your Streakbar account and keep your streak alive."
              : "We’ll send a secure, one-time link to your registered email so you can reset your password in seconds."}
          </p>
        </div>

        <div className="auth-visual-foot">
          <div className="auth-feature-strip">
            <span>
              <ShieldCheck size={14} /> Encrypted links
            </span>
            <span>
              <KeyRound size={14} /> One-time token
            </span>
          </div>
          <small>STREAKBAR · TRAINING CLUB</small>
        </div>
      </div>

      <section className="auth-panel">
        <div className="auth-card auth-enter">
          <div className="auth-card-head">
            <span className="auth-icon-badge" aria-hidden="true">
              {done ? (
                <CheckCircle2 size={22} />
              ) : reset ? (
                <KeyRound size={22} />
              ) : (
                <Mail size={22} />
              )}
            </span>
            <p className="eyebrow">
              <i />
              {portal === "admin" ? "Admin portal" : portal === "gym" ? "Gym portal" : "Member workspace"}
            </p>
            <h1>
              {reset ? "Reset password" : "Forgot password"}
              <span className="accent">.</span>
            </h1>
            <p className="auth-lead">
              {done
                ? reset
                  ? "Your account credentials are updated."
                  : "Check your inbox and follow the link inside."
                : reset
                  ? "Enter a new password of at least 10 characters."
                  : "Enter the email linked to your Streakbar account."}
            </p>
          </div>

          {done ? (
            <div className="auth-success-box" role="status">
              <CheckCircle2 size={20} />
              <p>
                {reset
                  ? "Password changed. Sign in with your new password."
                  : "If this email has a password account, check your inbox for a reset link."}
              </p>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit}>
              {reset ? (
                <>
                  <label className="auth-field">
                    <span>New password (at least 10 characters)</span>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        name="password"
                        type={showPass ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="At least 10 characters"
                        required
                        minLength={10}
                        maxLength={72}
                      />
                      <button
                        type="button"
                        className="auth-eye-btn"
                        aria-label={showPass ? "Hide password" : "Show password"}
                        onClick={() => setShowPass((v) => !v)}
                      >
                        {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>
                  <label className="auth-field">
                    <span>Confirm new password</span>
                    <div className="auth-input-wrap">
                      <Lock size={16} className="auth-input-icon" aria-hidden="true" />
                      <input
                        name="confirm"
                        type={showConfirm ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Re-enter your new password"
                        required
                      />
                      <button
                        type="button"
                        className="auth-eye-btn"
                        aria-label={showConfirm ? "Hide password" : "Show password"}
                        onClick={() => setShowConfirm((v) => !v)}
                      >
                        {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>
                </>
              ) : (
                <label className="auth-field">
                  <span>Email</span>
                  <div className="auth-input-wrap">
                    <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      maxLength={254}
                      required
                    />
                  </div>
                </label>
              )}

              <button className="primary auth-submit-btn" disabled={busy}>
                {busy ? (
                  <>
                    <Loader2 size={17} className="auth-spin" aria-hidden="true" />
                    Sending…
                  </>
                ) : (
                  <>
                    <span>{reset ? "Change password" : "Send reset link"}</span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          )}

          {error && (
            <div role="alert" className="auth-error-box">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div className="auth-links-row">
            {reset && !done && (
              <Link className="auth-link-btn" href="/forgot-password">
                Request a new link
              </Link>
            )}
            <Link className="auth-link-btn is-back" href={signIn}>
              <ArrowLeft size={15} />
              Back to sign in
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
