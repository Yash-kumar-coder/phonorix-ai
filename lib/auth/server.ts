import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { supabaseKey, supabaseUrl } from "./config";

export async function authClient(writeCookies = false) {
  if (!supabaseUrl || !supabaseKey) return null;
  const jar = await cookies();
  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        if (writeCookies) {
          for (const { name, value, options } of values)
            jar.set(name, value, options);
        }
      },
    },
  });
}

export const verifiedUser = cache(async () => {
  const client = await authClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
});
