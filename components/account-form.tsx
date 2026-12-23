"use client";
import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

export default function AccountForm({ mode }: { mode: "login" | "reset" }) {
  const [message, setMessage] = useState("");
  const [signup, setSignup] = useState(false);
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
      {!reset && <h2>{signup ? "Create account" : "Log in"}</h2>}
      <p>
        {signup
          ? "New to Phonorix AI? Preview the signup form and continue to the demo dashboard. No account will be created."
          : reset
            ? "Enter the email for your account. This preview cannot send a reset link."
            : "Already have an account? Use your email and password when authentication is connected. This preview does not sign you in."}
      </p>
      <div className="public-card">
        {!reset && (
          <>
            <button
              className="google-button"
              type="button"
              onClick={() =>
                setMessage(
                  "Google sign-in is unavailable until authentication is connected.",
                )
              }
            >
              {/* Google G artwork from Google Identity. */}
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 118 120"
              >
                <path
                  fill="#4285F4"
                  d="M117.6,61.3636364 C117.6,57.1090909 117.218182,53.0181818 116.509091,49.0909091 L60,49.0909091 L60,72.3 L92.2909091,72.3 C90.9,79.8 86.6727273,86.1545455 80.3181818,90.4090909 L80.3181818,105.463636 L99.7090909,105.463636 C111.054545,95.0181818 117.6,79.6363636 117.6,61.3636364 L117.6,61.3636364 Z"
                />
                <path
                  fill="#34A853"
                  d="M60,120 C76.2,120 89.7818182,114.627273 99.7090909,105.463636 L80.3181818,90.4090909 C74.9454545,94.0090909 68.0727273,96.1363636 60,96.1363636 C44.3727273,96.1363636 31.1454545,85.5818182 26.4272727,71.4 L6.38181818,71.4 L6.38181818,86.9454545 C16.2545455,106.554545 36.5454545,120 60,120 L60,120 Z"
                />
                <path
                  fill="#FBBC05"
                  d="M26.4272727,71.4 C25.2272727,67.8 24.5454545,63.9545455 24.5454545,60 C24.5454545,56.0454545 25.2272727,52.2 26.4272727,48.6 L26.4272727,33.0545455 L6.38181818,33.0545455 C2.31818182,41.1545455 0,50.3181818 0,60 C0,69.6818182 2.31818182,78.8454545 6.38181818,86.9454545 L26.4272727,71.4 L26.4272727,71.4 Z"
                />
                <path
                  fill="#EA4335"
                  d="M60,23.8636364 C68.8090909,23.8636364 76.7181818,26.8909091 82.9363636,32.8363636 L100.145455,15.6272727 C89.7545455,5.94545455 76.1727273,0 60,0 C36.5454545,0 16.2545455,13.4454545 6.38181818,33.0545455 L26.4272727,48.6 C31.1454545,34.4181818 44.3727273,23.8636364 60,23.8636364 L60,23.8636364 Z"
                />
              </svg>
              Continue with Google
            </button>
            <div className="auth-divider">or</div>
          </>
        )}
        <form
          key={signup ? "signup" : "login"}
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
            {reset
              ? "Send reset link"
              : signup
                ? "Continue to demo dashboard"
                : "Log in"}
          </button>
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
        </form>
        {reset ? (
          <p>
            <Link href="/login">Back to log in</Link>
          </p>
        ) : (
          <>
            {!signup && (
              <p>
                <Link href="/forgot-password">Forgot password?</Link>
              </p>
            )}
            <p>
              {signup ? "Already have an account?" : "New to Phonorix AI?"}{" "}
              <button
                type="button"
                className="auth-mode"
                onClick={() => {
                  setSignup(!signup);
                  setMessage("");
                }}
              >
                {signup ? "Log in" : "Create account"}
              </button>
            </p>
          </>
        )}
      </div>
      <Link href="/dashboard">Open demo dashboard</Link>
    </>
  );
}
