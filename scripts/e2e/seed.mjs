// Fills the bench's empty database: Ewan's public settings (the departure moved to yesterday, so the trail has
// begun), the trail the site draws (trail.json, copied from the live site's public storage) and an admin account
// for the robot. Reads only public data from the live site; writes only to the local database.
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";

const LIVE = "https://jmedorwtksxxnzwyjvbz.supabase.co";
const LIVE_KEY = "sb_publishable_-XKxRnwVevyUpGjZ9HF0NQ_4B_ykHCx";
const url = process.env.SB_API_URL;
const service = process.env.SB_SERVICE_ROLE_KEY || process.env.SB_SECRET_KEY;
if (!url || !service) throw new Error("no local database (SB_API_URL, SB_SERVICE_ROLE_KEY)");
const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const must = (what, r) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

// ---- settings: the live ones, where the local table has the same columns (a missing one is reported: the
// repository's migrations would then lag behind the live database)
const live = (await (await fetch(`${LIVE}/rest/v1/settings?id=eq.1&select=*`, { headers: { apikey: LIVE_KEY } })).json())[0];
const local = must("read local settings", await db.from("settings").select("*").eq("id", 1).single());
const nzToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date());
const yesterday = new Date(Date.parse(`${nzToday}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const copy = {};
const missing = [];
for (const [k, v] of Object.entries(live)) {
  if (k === "id" || k === "updated_at") continue;
  if (k in local) copy[k] = v; else missing.push(k);
}
copy.start_date = yesterday;
must("write settings", await db.from("settings").update(copy).eq("id", 1));
console.log(`settings copied (departure set to ${yesterday})${missing.length ? `; NOT IN THE REPOSITORY'S TABLE: ${missing.join(", ")}` : ""}`);
const extra = Object.keys(local).filter((k) => !(k in live));
if (extra.length) console.log(`settings columns only in the repository: ${extra.join(", ")}`);

// ---- the trail
const trail = await (await fetch(`${LIVE}/storage/v1/object/public/site/trail.json`)).text();
writeFileSync("/tmp/trail.json", trail);
must("upload trail", await db.storage.from("site").upload("trail.json", new Blob([trail], { type: "application/json" }), { upsert: true, contentType: "application/json" }));
console.log(`trail.json copied (${Math.round(trail.length / 1024)} kB)`);

// ---- the admin account (the robot's; the password never leaves this machine)
const email = "ewan-bench@example.com";
const password = crypto.randomUUID();
const user = must("create admin", await db.auth.admin.createUser({ email, password, email_confirm: true })).user;
must("make admin", await db.rpc("svc_add_admin", { p_user: user.id }));
writeFileSync("/tmp/e2e-admin.json", JSON.stringify({ email, password }));
// the automatic tracking's password (the phone's tracking app sends it with each position)
must("tracking password", await db.rpc("svc_set_secret", { p_key: "owntracks_password", p_value: "bench-tracking" }));
console.log("admin account ready");
