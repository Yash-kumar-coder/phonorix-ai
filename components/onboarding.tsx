"use client";
import Link from "next/link";
import { useState } from "react";
import { platforms, scan } from "../lib/scanner";

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([...platforms]);
  const [error, setError] = useState("");
  return (
    <>
      <p>Demo setup · Step {step + 1} of 3</p>
      <form
        className="public-card public-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (step === 1 && !selected.length)
            return setError("Choose at least one platform.");
          if (step === 0 && description.trim().length < 10)
            return setError("Describe your product in at least 10 characters.");
          setError("");
          setStep(step + 1);
        }}
      >
        {step === 0 && (
          <label>
            Describe your product
            <textarea
              rows={4}
              required
              minLength={10}
              maxLength={200}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
        )}
        {step === 1 && (
          <fieldset>
            <legend>Choose platforms</legend>
            {platforms.map((platform) => (
              <label key={platform} className="check">
                <input
                  type="checkbox"
                  checked={selected.includes(platform)}
                  onChange={(event) => {
                    setSelected(
                      event.target.checked
                        ? [...selected, platform]
                        : selected.filter((value) => value !== platform),
                    );
                    setError("");
                  }}
                />
                {platform}
              </label>
            ))}
            <p>
              LinkedIn is assisted. X, Indie Hackers and Product Hunt are coming
              soon.
            </p>
          </fieldset>
        )}
        {step === 2 && (
          <>
            <h2>First scan preview</h2>
            <p>
              Demo data · Sample conversations are ready to review. This step
              made no live searches.
            </p>
            <ul>
              {scan(description)
                .filter((item) => selected.includes(item.platform))
                .map((item) => (
                  <li key={item.platform}>
                    {item.platform} · Sample conversation
                  </li>
                ))}
            </ul>
            <a
              className="primary-cta"
              href="/dashboard"
              onClick={(event) => {
                try {
                  sessionStorage.setItem(
                    "phonorix-onboarding",
                    JSON.stringify({
                      description: description.trim(),
                      selected,
                    }),
                  );
                } catch {
                  event.preventDefault();
                  setError(
                    "Browser storage is unavailable. Use Skip setup to open the demo.",
                  );
                }
              }}
            >
              Open demo dashboard
            </a>
          </>
        )}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {step < 2 && (
          <button className="primary-cta">
            {step === 0 ? "Choose platforms" : "Preview first scan"}
          </button>
        )}
        {step > 0 && (
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setStep(step - 1);
              setError("");
            }}
          >
            Back
          </button>
        )}
      </form>
      <Link href="/dashboard">Skip setup</Link>
    </>
  );
}
