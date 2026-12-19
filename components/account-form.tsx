"use client";
import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

export default function AccountForm({
  mode,
}: {
  mode: "login" | "signup" | "reset";
}) {
  const [message, setMessage] = useState("");
  const signup = mode === "signup";
  const reset = mode === "reset";
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signup) {
      window.location.assign("/dashboard");
      return;
    }
    setMessage(
      reset
        ? "Password reset is unavailable until authentication is connected. No email was sent."
        : "Authentication is not connected. Your details were not sent. You can try the demo below.",
    );
    event.currentTarget.reset();
  }

  return (
    <>
      <p>
        Account access is unavailable in this frontend preview. Use demo mode to
        explore the workspace.
      </p>
      <div className="public-card">
        <form
          className="public-form"
          onSubmit={submit}
          onChange={() => setMessage("")}
          onInvalid={() =>
            setMessage("Check the highlighted field before continuing.")
          }
        >
          {signup && (
            <label>
              Name
              <input
                autoComplete="name"
                required
                maxLength={100}
                pattern={".*\\S.*"}
              />
            </label>
          )}
          <label>
            Email
            <input type="email" autoComplete="email" required maxLength={254} />
          </label>
          {!reset && (
            <label>
              Password
              <input
                type="password"
                aria-describedby={signup ? "signup-password-hint" : undefined}
                autoComplete={signup ? "new-password" : "current-password"}
                required
                minLength={signup ? 8 : undefined}
                maxLength={128}
              />
            </label>
          )}
          {signup && (
            <small id="signup-password-hint">At least 8 characters.</small>
          )}
          {signup && (
            <label className="check">
              <input type="checkbox" required />
              <span>
                I accept the <Link href="/terms">Terms</Link> and have read the{" "}
                <Link href="/privacy">Privacy Policy</Link>.
              </span>
            </label>
          )}
          <button className="primary-cta">
            {reset ? "Send reset link" : signup ? "Continue to demo dashboard" : "Log in"}
          </button>
          {!reset && (
            <button
              className="secondary"
              type="button"
              onClick={() =>
                setMessage(
                  "Google sign-in is unavailable until authentication is connected.",
                )
              }
            >
              Continue with Google
            </button>
          )}
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
        </form>
        {mode === "login" && (
          <p>
            <Link href="/forgot-password">Forgot password?</Link> ·{" "}
            <Link href="/signup">Sign up</Link>
          </p>
        )}
        {mode !== "login" && (
          <p>
            <Link href="/login">Back to log in</Link>
          </p>
        )}
      </div>
      <Link href="/dashboard">
        Open demo dashboard
      </Link>
    </>
  );
}
