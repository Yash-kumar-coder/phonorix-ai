import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseKey, supabaseUrl } from "./lib/auth/config";

export async function middleware(request: NextRequest) {
  if (!supabaseUrl || !supabaseKey) return NextResponse.next();

  let response = NextResponse.next({ request });
  const client = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values, headers) => {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values)
          response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {}))
          response.headers.set(name, value);
      },
    },
  });

  // Refresh cookies before server components read the session.
  await client.auth.getUser();
  return response;
}

export const config = {
  matcher: [
    "/",
    "/demo",
    "/privacy",
    "/terms",
    "/login",
    "/forgot-password",
    "/update-password",
    "/dashboard",
  ],
};
