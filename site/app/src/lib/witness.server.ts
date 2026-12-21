// The witness service. It keeps checkpoints of each visit's hash chain (event count, head hash,
// time) and photo fingerprints, never a visit's words, photos or locations. Verifying a log means
// recomputing its chain here and comparing it with every checkpoint taken while the visit ran: a
// rewrite that recomputes every hash on the phone still fails against them.
//
// Visits are scoped to a random browser id in an HttpOnly cookie, so one visitor can neither read
// nor pollute another's checkpoints. Every query is parameterised.
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { bindings } from "./bindings.server";
import {
  ID_RE,
  LIMITS,
  bestMatch,
  chainHeads,
  compareCheckpoints,
  parseEvents,
  parsePhoto,
  parseWitness,
  readBrowserId,
  type Checkpoint,
  type PrintRow,
} from "./witness";

const COOKIE = "sk_browser";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180;
const REGISTRY = "registry";

// ---------- HTTP ----------

function json(body: unknown, status = 200, setCookie?: string): Response {
  const headers = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  if (setCookie) headers.append("set-cookie", setCookie);
  return new Response(JSON.stringify(body), { status, headers });
}

/** JSON only (a cross-site form cannot send it without a preflight this API never answers), size-capped. */
async function readBody(request: Request, maxBytes: number): Promise<{ ok: true; value: unknown } | { ok: false; res: Response }> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) return { ok: false, res: json({ error: "json_only" }, 415) };
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return { ok: false, res: json({ error: "too_large" }, 413) };
  const text = await request.text();
  if (text.length > maxBytes) return { ok: false, res: json({ error: "too_large" }, 413) };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, res: json({ error: "bad_json" }, 400) };
  }
}

function database(): D1Database | null {
  return bindings().DB ?? null;
}

export async function handleWitness(request: Request, id: string): Promise<Response> {
  if (!ID_RE.test(id)) return json({ error: "bad_id" }, 400);
  const body = await readBody(request, LIMITS.witnessBytes);
  if (!body.ok) return body.res;
  const input = parseWitness(body.value);
  if (!input) return json({ error: "bad_input" }, 400);
  const db = database();
  if (!db) return json({ error: "no_database" }, 503);

  let browser = readBrowserId(request);
  let setCookie: string | undefined;
  if (!browser) {
    browser = crypto.randomUUID();
    setCookie = `${COOKIE}=${browser}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}`;
  }

  const same = await db
    .prepare("SELECT head FROM checkpoints WHERE owner = ? AND session_id = ? AND n = ?")
    .bind(browser, id, input.n)
    .first<{ head: string }>();
  if (same && same.head !== input.head) {
    // the same point in the visit now hashes differently: the log was rewritten
    return json({ ok: false, error: "conflict", n: input.n }, 409, setCookie);
  }
  if (!same) {
    const count = await db.prepare("SELECT COUNT(*) AS c FROM checkpoints WHERE owner = ?").bind(browser).first<{ c: number }>();
    if ((count?.c ?? 0) >= LIMITS.checkpointsPerBrowser) return json({ error: "limit" }, 429, setCookie);
  }

  const now = Date.now();
  const statements: D1PreparedStatement[] = [];
  if (!same) {
    statements.push(
      db
        .prepare("INSERT OR IGNORE INTO checkpoints (owner, session_id, n, head, pack_id, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(browser, id, input.n, input.head, input.packId, input.source, now),
    );
  }
  if (input.photos.length) {
    const prints = await db.prepare("SELECT COUNT(*) AS c FROM photo_prints WHERE owner = ?").bind(browser).first<{ c: number }>();
    if ((prints?.c ?? 0) + input.photos.length <= LIMITS.printsPerBrowser) {
      for (const p of input.photos) {
        statements.push(
          db
            .prepare("INSERT OR IGNORE INTO photo_prints (owner, sha256, dhash, job, session_id, created_at) VALUES (?, ?, ?, ?, ?, ?)")
            .bind(browser, p.sha256, p.dhash, input.job, id, now),
        );
      }
    }
  }
  if (statements.length) await db.batch(statements);
  const total = await db
    .prepare("SELECT COUNT(*) AS c FROM checkpoints WHERE owner = ? AND session_id = ?")
    .bind(browser, id)
    .first<{ c: number }>();
  return json({ ok: true, checkpoints: total?.c ?? 0 }, 200, setCookie);
}

export async function handleVerify(request: Request, id: string): Promise<Response> {
  if (!ID_RE.test(id)) return json({ error: "bad_id" }, 400);
  const body = await readBody(request, LIMITS.verifyBytes);
  if (!body.ok) return body.res;
  const events = parseEvents(body.value);
  if (!events) return json({ error: "bad_input" }, 400);
  const db = database();
  if (!db) return json({ error: "no_database" }, 503);
  const browser = readBrowserId(request);
  const rows = browser
    ? (
        await db
          .prepare("SELECT n, head FROM checkpoints WHERE owner = ? AND session_id = ? ORDER BY n")
          .bind(browser, id)
          .all<Checkpoint>()
      ).results
    : [];
  return json(compareCheckpoints(chainHeads(events), rows));
}

export async function handlePhotoSeen(request: Request): Promise<Response> {
  const body = await readBody(request, LIMITS.photoBytes);
  if (!body.ok) return body.res;
  const q = parsePhoto(body.value);
  if (!q) return json({ error: "bad_input" }, 400);
  const db = database();
  if (!db) return json({ error: "no_database" }, 503);
  const browser = readBrowserId(request);
  const own = browser && !q.sample;
  const rows = (
    await db
      .prepare(`SELECT sha256, dhash, job, session_id FROM photo_prints WHERE owner = ?${own ? " OR owner = ?" : ""} LIMIT 2500`)
      .bind(...(own ? [REGISTRY, browser] : [REGISTRY]))
      .all<PrintRow>()
  ).results;
  return json({ match: bestMatch(q, rows) });
}
