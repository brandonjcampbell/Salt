// A stand-in for @relate/relate, for testing engine/relate-store.mjs without
// the real package. It does not run Cypher. It recognises the store's own
// statements by the name in their first line and does to an in-memory graph
// what each is meant to do. So these tests check the store's logic (what it
// saves, what it loads, in what order), and say nothing about whether the
// Cypher is valid. scripts/relate-smoke.mjs checks that, against real Relate.

const stores = new Map();   // path → data, so reopening a path finds what was saved

function emptyData() {
  return { concepts: new Map(), triples: new Map(), firings: new Map(), meta: null };
}
const copy = (d) => ({
  concepts: new Map([...d.concepts].map(([k, v]) => [k, { ...v }])),
  triples: new Map([...d.triples].map(([k, v]) => [k, { ...v }])),
  firings: new Map([...d.firings].map(([k, v]) => [k, { ...v }])),
  meta: d.meta,
});

class Connection {
  constructor(path) { this.path = path; this.tx = null; this.calls = []; }
  get data() { return this.tx || stores.get(this.path); }
  begin() { this.tx = copy(stores.get(this.path)); }
  commit() { stores.set(this.path, this.tx); this.tx = null; return "relate:1"; }
  rollback() { this.tx = null; }
  query(cypher, params = {}) {
    const name = /^\/\/ neosalt:(\w+)/.exec(cypher)?.[1];
    this.calls.push(name);
    const d = this.data, sortN = (a, b) => a.n - b.n;
    const touchNode = (id) => { if (!d.concepts.has(id)) d.concepts.set(id, { id, n: null }); };
    switch (name) {
      case "schema": return { rows: [] };
      case "loadMeta": return { rows: d.meta === null ? [] : [{ data: d.meta }] };
      case "loadConcepts":
        return { rows: [...d.concepts.values()].filter(c => c.n !== null && c.n !== undefined).sort(sortN)
          .map(c => ({ id: c.id, layer: c.layer ?? null, body: c.body ?? null, label: c.label ?? null, n: c.n })) };
      case "loadTriples": return { rows: [...d.triples.values()].sort(sortN).map(t => ({ ...t })) };
      case "loadFirings": return { rows: [...d.firings.values()].sort(sortN).map(f => ({ data: f.data })) };
      case "saveConcepts":
        for (const c of params.rows) d.concepts.set(c.id, { ...(d.concepts.get(c.id) || {}), ...c });
        return { rows: [] };
      case "saveTriples":
        for (const t of params.rows) { touchNode(t.subject); touchNode(t.target); d.triples.set(t.key, { ...(d.triples.get(t.key) || {}), ...t }); }
        return { rows: [] };
      case "saveFirings":
        for (const f of params.rows) d.firings.set(f.id, { ...f });
        return { rows: [] };
      case "saveMeta": d.meta = params.data; return { rows: [] };
      default: throw new Error(`fake relate: unknown statement: ${cypher.slice(0, 60)}`);
    }
  }
}

export const fakeRelate = {
  Database: {
    open(path) {
      if (!stores.has(path)) stores.set(path, emptyData());
      return { connect: () => new Connection(path), checkpoint() {} };
    },
  },
  // Test helpers, not part of the real package.
  _forget(path) { stores.delete(path); },
  _peek(path) { return stores.get(path); },
};
