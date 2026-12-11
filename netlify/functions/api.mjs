// BugSnap API: stores and serves report records in Neon Postgres.
// Zero dependencies. Uses Neon's SQL-over-HTTP endpoint with fetch().
//
// Environment variables (set in Netlify > Site configuration > Environment variables):
//   DATABASE_URL   Neon connection string (postgresql://user:pass@ep-xxx.region.aws.neon.tech/db?sslmode=require)
//   BUGSNAP_KEY    A long random secret. Paste the same value into BugSnap > Settings > API key.
//
// Routes (site is served under /api):
//   GET  /api/ping              (needs key)  checks the database and creates the table if missing
//   POST /api/reports           (needs key)  saves a report
//   GET  /api/report?id=<uuid>  (public)     reads one report (the id is an unguessable UUID)

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-bugsnap-key",
  "Access-Control-Max-Age": "86400",
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS },
  });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY = 512 * 1024;

async function sql(query, params = []) {
  const conn = process.env.DATABASE_URL;
  if (!conn) throw new Error("DATABASE_URL is not set on the server.");
  const host = new URL(conn).hostname;
  const res = await fetch(`https://${host}/sql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Neon-Connection-String": conn },
    body: JSON.stringify({ query, params }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.message || `Neon error ${res.status}`);
  return out.rows ?? [];
}

let ready;
const ensureTable = () =>
  (ready ??= sql(`create table if not exists reports (
      id uuid primary key,
      created_at timestamptz not null default now(),
      description text,
      kind text not null,
      file_path text,
      page_url text,
      meta jsonb not null default '{}'::jsonb
    )`).catch((e) => {
    ready = undefined;
    throw e;
  }));

const authed = (req) => {
  const key = process.env.BUGSNAP_KEY;
  const given = req.headers.get("x-bugsnap-key") || "";
  if (!key || given.length !== key.length) return false;
  let diff = 0;
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
};

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, "").split("/").pop();
  try {
    if (route === "ping" && req.method === "GET") {
      if (!authed(req)) return json({ error: "Wrong or missing API key." }, 401);
      await ensureTable();
      return json({ ok: true });
    }

    if (route === "reports" && req.method === "POST") {
      if (!authed(req)) return json({ error: "Wrong or missing API key." }, 401);
      const raw = await req.text();
      if (raw.length > MAX_BODY) return json({ error: "Report is too large." }, 413);
      const r = JSON.parse(raw);
      if (!UUID.test(r.id ?? "")) return json({ error: "Invalid id." }, 400);
      if (!["video", "image", "screenshot"].includes(r.kind)) return json({ error: "Invalid kind." }, 400);
      await ensureTable();
      await sql(
        `insert into reports (id, description, kind, file_path, page_url, meta)
         values ($1, $2, $3, $4, $5, $6::jsonb)`,
        [r.id, r.description ?? "", r.kind, r.file_path ?? null, r.page_url ?? null, JSON.stringify(r.meta ?? {})],
      );
      return json({ ok: true }, 201);
    }

    if (route === "report" && req.method === "GET") {
      const id = url.searchParams.get("id") ?? "";
      if (!UUID.test(id)) return json(null);
      await ensureTable();
      const [row] = await sql(
        `select id, created_at, description, kind, file_path, page_url, meta::text as meta
           from reports where id = $1`,
        [id],
      );
      if (!row) return json(null);
      return json({ ...row, meta: typeof row.meta === "string" ? JSON.parse(row.meta) : (row.meta ?? {}) });
    }

    return json({ error: "Not found." }, 404);
  } catch (e) {
    console.error(e);
    return json({ error: "Server error: " + e.message }, 500);
  }
};

export const config = { path: ["/api/ping", "/api/reports", "/api/report"] };
