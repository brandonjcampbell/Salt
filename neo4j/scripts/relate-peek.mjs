// Reads a Relate chunk that no app is holding, for the hub's Relate viewer, and exits (so the chunk is free again
// for the app that keeps it). Read-only.
//   node scripts/relate-peek.mjs <chunk.rl>              what it holds: counts and the latest statements, as JSON
//   node scripts/relate-peek.mjs <chunk.rl> "<cypher>"   the rows of a read-only query, as JSON
import { createRequire } from "node:module";
const [path, cypher] = process.argv.slice(2);
const out = (o) => { process.stdout.write(JSON.stringify(o, (k, v) => typeof v === "bigint" ? Number(v) : v)); process.exit(0); };
try {
  const relate = createRequire(import.meta.url)("@relate/relate");
  const c = relate.Database.open(path, { readOnly: true }).connect();
  if (cypher) out({ rows: c.query(cypher).rows });
  const bare = (id) => { const s = String(id); if (s.endsWith("#=")) return Number(s.slice(0, -2)); if (s.startsWith('"')) return s.slice(1); const i = s.lastIndexOf("#"); return i > 0 ? s.slice(0, i) : s; };
  const n = c.query("MATCH ()-[r:TRIPLE]->() WHERE r.author <> 'salt' RETURN count(r) AS n, sum(CASE WHEN r.seq IS NULL THEN 1 ELSE 0 END) AS unpublished").rows[0];
  const rows = c.query("MATCH (s)-[r:TRIPLE]->(o) WHERE r.author <> 'salt' RETURN s.id AS s, r.pred AS p, o.id AS o, r.author AS author, r.seq AS seq, r.firing AS firing ORDER BY r.n DESC LIMIT 30").rows;
  out({ path, statements: Number(n.n), unpublished: Number(n.unpublished), latest: rows.map(r => ({ subject: bare(r.s), link: bare(r.p), target: bare(r.o), author: r.author, seq: r.seq ?? null, derived: !!r.firing })) });
} catch (e) { out({ error: String(e.message).split("\n")[0] }); }
