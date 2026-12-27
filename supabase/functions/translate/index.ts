import { createClient } from "npm:@supabase/supabase-js@2.120.0";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { texts } = await req.json();
    if (!Array.isArray(texts) || texts.length > 50 || texts.some((t) => typeof t !== "string") || texts.join("").length > 20000) return reply({ error: "bad_request" }, 400);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const hashes = await Promise.all(texts.map(async (t) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))), (b) => b.toString(16).padStart(2, "0")).join("")));
    const { data } = await db.from("translations").select("hash,en").in("hash", hashes);
    const known = new Map((data ?? []).map((r) => [r.hash, r.en]));
    const missing = texts.map((t, i) => ({ t, h: hashes[i] })).filter((x) => !known.has(x.h));
    if (missing.length) {
      const key = Deno.env.get("AZURE_TRANSLATOR_KEY");
      if (!key) return reply({ error: "not_configured" }, 503);
      const res = await fetch("https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=bn&to=en", {
        method: "POST",
        headers: { "Ocp-Apim-Subscription-Key": key, "Ocp-Apim-Subscription-Region": Deno.env.get("AZURE_TRANSLATOR_REGION") ?? "global", "Content-Type": "application/json" },
        body: JSON.stringify(missing.map((x) => ({ Text: x.t }))),
      });
      if (!res.ok) return reply({ error: "provider" }, 502);
      const out = await res.json();
      const rows = missing.map((x, i) => ({ hash: x.h, en: out[i].translations[0].text }));
      rows.forEach((r) => known.set(r.hash, r.en));
      await db.from("translations").upsert(rows);
    }
    return reply({ translations: hashes.map((h) => known.get(h)) });
  } catch {
    return reply({ error: "failed" }, 500);
  }
});
