// Supabase edge function "game": the only way clients change the online game.
// All logic lives in handler.js, built from src/server/handler.ts with
// `npm run build:edge`. See docs/online.md for how to deploy.
import { createClient } from "npm:@supabase/supabase-js@2";
import { Fail, cors, handle, json } from "./handler.js";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    return json(await handle(db, token, body, Date.now()));
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Noe gikk galt på serveren." }, 500);
  }
});
