import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "../auth/config";
import { exaKey, redditOAuth } from "./sources";
import { authClient } from "../auth/server";

export const aiMissing =
  "Set GEMINI_API_KEY or OPENAI_API_KEY for scoring and drafts. Keyword scans can still save posts.";
export const adminMissing = "Set SUPABASE_SECRET_KEY on the server to enable scans.";
export function aiProvider() {
  if (process.env.GEMINI_API_KEY?.trim()) return "Gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "OpenAI";
}

export function canPost(user: string) {
  return !!(
    process.env.SUPABASE_SECRET_KEY &&
    redditOAuth() &&
    process.env.REDDIT_USER_TOKEN &&
    process.env.REDDIT_OWNER_USER_ID === user
  );
}

export function notices() {
  const list = [];
  if (!process.env.SUPABASE_SECRET_KEY) list.push(adminMissing);
  if (!aiProvider()) list.push(aiMissing);
  if (!exaKey()) list.push("Set EXA_API_KEY for LinkedIn search and Reddit fallback.");
  else if (!redditOAuth())
    list.push(
      "Exa searches public Reddit and LinkedIn posts. Connect Chrome in Settings for LinkedIn posting or share manually.",
    );
  if (!redditOAuth() && !exaKey())
    list.push(
      "Reddit public search is limited. Configure Exa or Reddit OAuth to improve access.",
    );
  if (!process.env.CRON_SECRET) list.push("Scheduled scans need CRON_SECRET.");
  return list;
}

export function scannerClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || !supabaseUrl) return null;
  return createClient(supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export function message(message: string, status = 200) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

// Never accept a user ID from the request body or share the admin client's session.
export async function requestUser(request: Request) {
  const origin = request.headers.get("origin");
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    (origin && URL.parse(origin)?.host !== request.headers.get("host"))
  )
    return message("Use the dashboard to submit this request.", 403);
  const client = await authClient(true);
  const user = (await client?.auth.getUser())?.data.user;
  return user?.id ?? message("Sign in to continue.", 401);
}
