import { NextResponse } from "next/server";
import { authClient } from "../../../lib/auth/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (code) {
    const client = await authClient(true);
    if (client) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (!error) {
        const response = NextResponse.redirect(new URL("/dashboard", url));
        response.headers.set("Cache-Control", "private, no-store");
        return response;
      }
    }
  }
  return NextResponse.redirect(new URL("/login", url));
}
