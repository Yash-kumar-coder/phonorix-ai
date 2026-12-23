import { authClient } from "../../../lib/auth/server";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  let location = "/login?expired=1";
  if (code) {
    const client = await authClient(true);
    if (client) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (!error) {
        location =
          params.get("recovery") === "1" ? "/update-password" : "/dashboard";
      }
    }
  }
  return new Response(null, {
    status: 303,
    headers: { Location: location, "Cache-Control": "private, no-store" },
  });
}
