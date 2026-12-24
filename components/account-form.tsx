"use client";
import { browserClient } from "../lib/auth/browser";
import { supabaseKey, supabaseUrl } from "../lib/auth/config";
import Link from "next/link";
import { trackEvent } from "../lib/analytics";
import { useState } from "react";
import type { FormEvent } from "react";

export default function AccountForm({
  mode,
}: {
  mode: "login" | "reset" | "update";
}) {
  const [message, setMessage] = useState("");
  const [signup, setSignup] = useState(false);
  const reset = mode === "reset";
  const update = mode === "update";
  const [busy, setBusy] = useState(false);

  async function signInWithGoogle() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const client = browserClient();
      if (!client) {
        setMessage("Authentication is unavailable.");
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin + "/auth/callback" },
      });
      if (error) setMessage("Could not start Google sign-in. Please try again.");
    } catch {
      setMessage("Could not reach authentication. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");
    setMessage("");
    setBusy(true);
    try {
      const client = browserClient();
      if (!client) {
        setMessage(
          reset
            ? "Authentication is unavailable. No email was sent."
            : "Authentication is unavailable. Your details were not sent.",
        );
        return;
      }
      const callback = window.location.origin + "/auth/callback";
      if (reset) {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: callback + "?recovery=1",
        });
        setMessage(
          error
            ? "Could not request a reset. Please retry later."
            : "If an account exists, check your email and open the reset link in this browser.",
        );
        return;
      }
      if (update) {
        const { error } = await client.auth.updateUser({ password });
        if (error) {
          setMessage(
            "Could not update the password. Try a different password or request another reset link.",
          );
          return;
        }
      } else if (signup) {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: callback,
            data: { name: String(values.get("name")).trim() },
          },
        });
        if (error) {
          setMessage(
            error.code === "weak_password"
              ? "Choose a stronger password."
              : "Could not create your account. Check the details or try again later.",
          );
          return;
        }
        trackEvent("signup");
        if (!data.session) {
          form.reset();
          setMessage(
            "Check your email for a confirmation link and open it in this browser. If you already have an account, log in.",
          );
          return;
        }
      } else {
        const { error } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (error) {
          setMessage(
            error.code === "email_not_confirmed"
              ? "Confirm your email before logging in."
              : "Could not log in. Check your email and password or try again later.",
          );
          return;
        }
      }
      window.location.replace("/dashboard");
    } catch {
      setMessage("Could not reach authentication. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {mode === "login" && <h2>{signup ? "Create account" : "Log in"}</h2>}
      <p>
        {!supabaseUrl || !supabaseKey
          ? "Preview only. Authentication is unavailable."
          : signup
            ? "Enter your details to create a Phonorix AI account."
            : reset
              ? "Enter your account email to request a reset link."
              : update
                ? "Choose a new password for your account."
                : "Continue with Google or use your email and password."}
      </p>
      <div className="public-card">
        {mode === "login" && (
          <>
            <button
              className="google-button"
              type="button"
              disabled={busy}
              onClick={signInWithGoogle}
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
          method="post"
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
                name="name"
                autoComplete="name"
                required
                maxLength={100}
                pattern={".*\\S.*"}
              />
            </label>
          )}
          {!update && (
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
          )}
          {!reset && (
            <label>
              Password
              <input
                name="password"
                type="password"
                aria-describedby={signup ? "signup-password-hint" : undefined}
                autoComplete={
                  signup || update ? "new-password" : "current-password"
                }
                required
                minLength={signup || update ? 8 : undefined}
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
          <button disabled={busy} className="primary-cta">
            {busy
              ? "Please wait…"
              : update
                ? "Update password"
                : reset
                  ? "Send reset link"
                  : signup
                    ? "Create account"
                    : "Log in"}
          </button>
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
        </form>
        {reset || update ? (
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
                disabled={busy}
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
      <Link href="/demo">Try the public demo</Link>
    </>
  );
}
