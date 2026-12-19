"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
export default function Callback() {
  const [failed, set] = useState(false);
  useEffect(() => {
    async function finish() {
      try {
        const client = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        );
        const { data, error } = await client.auth.getUser();
        if (!error && data.user && !location.hash.includes("error=")) {
          location.replace("/dashboard");
          return;
        }
      } catch {}
      set(true);
    }
    void finish();
  }, []);
  return (
    <main className="workspace">
      {failed ? <a href="/login">Sign-in failed. Try again</a> : "Signing in…"}
    </main>
  );
}
