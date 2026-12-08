// The salt explorer's window. It reads; it never writes a bundle.
//
// Layout follows salt's layers, engine first, one tab a layer down the left. Everything it knows comes from
// model.mjs; this file only draws it and follows what is clicked.

import { build, conceptMap, patternGraph, table, summary, patternCypher, implicationCypher, NOTATION } from "./model.mjs";
import { translate, checkProfile } from "/engine/cypher-rules.mjs";      // the engine's own translation: what Relate is asked

// A pattern as Cypher, by the engine's own translation. The reading half is a query in salt's read-only profile
// of Cypher. What is generated is not a Cypher write: salt adds it, authored, with the firing that says why.
function cypherOf(name, ofBody, genBody) {
  try {
    // (a statement asked for by its verb's noun, "r:claim", is in the database a record whose verb is that noun's)
    const t = translate(name, ofBody, genBody ?? [], "", { nouns: cur().nouns ?? {} });
    const term = (x) => typeof x === "string" ? `(${x})` : x && x.literal !== undefined ? `(:Concept {name: '${x.literal}'})` : `(${JSON.stringify(x)})`;
    const adds = [...Object.entries(t.mint ?? {}).map(([v, ty]) => `MINT (${v}:${ty})`), ...(t.assert ?? []).map(([s, p, o]) => `${term(s)}-[:${p}]->${term(o)}`)];
    return { match: t.match, adds, problems: checkProfile(t.match) };
  } catch (e) { return { error: String(e.message) }; }
}
function cypherBlock(c, { generates = true } = {}) {
  if (c.error) return `<details><summary>What Relate is asked</summary><p class="tri n">Not translated: ${esc(c.error)}</p></details>`;
  return `<details><summary>What Relate is asked</summary><p class="dim">The query the engine makes from this pattern today. ${c.problems.length ? `<span class="tri n">Outside salt's read-only profile: ${esc(c.problems.join("; "))}</span>` : "It is within salt's read-only profile of Cypher: it can find, and cannot change anything."}</p><pre class="mono">${esc(c.match)}</pre>`
    + (generates && c.adds.length ? `<p class="dim">For each row found, salt adds these, authored by whoever fired it and pointing at the row's premises.</p><pre class="mono">${esc(c.adds.join("\n"))}</pre>` : "") + `</details>`;
}

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// S.M is the salt that is open; S.E is salt's own library, read out of the engine. The engine layer shows S.E with
// the very same views the physics layer shows S.M with.
const cur = () => (S.layer === "engine" && S.E ? S.E : S.M);
const lawful = () => S.layer === "engine" || S.layer === "physics";      // the two layers that are concepts and contexts
const S = { M: null, E: null, layer: "physics", tab: "concepts", sel: null, find: "", positions: new Map(), notation: "salt" };
try { if (localStorage.getItem("salt-explorer-notation") === "cypher") S.notation = "cypher"; } catch { /* no storage: it starts in salt's notation */ }

// A pattern or an implication as it is written, in either notation, with the switch between them.
function written(salt, cypher) {
  const on = S.notation === "cypher";
  return `<h2 style="display:flex;align-items:center;gap:10px">As written <span class="seg"><button data-notation="salt" class="${on ? "" : "on"}">salt</button><button data-notation="cypher" class="${on ? "on" : ""}">Cypher</button></span></h2>
    <pre class="mono">${esc(on ? cypher : salt)}</pre>
    ${on ? `<p class="faint">The same pattern in Cypher's notation: a link is a relationship type, IS is a label, and what is generated is written as CREATE and SET. Salt would read the CREATE and SET as what to add and do the adding itself; the engine does not read this notation yet.</p>` : ""}`;
}

// ---------------------------------------------------------------- opening a salt
async function openFiles(files) {
  const bundles = [];
  for (const f of files) { try { bundles.push({ ...JSON.parse(await f.text()), file: f.name }); } catch (e) { alert(`${f.name} is not a salt bundle: ${e.message}`); return; } }
  show(bundles);
}
async function openListed(entry) {
  const bundles = [];
  for (const file of entry.files) { const r = await fetch(`/api/bundle?file=${encodeURIComponent(file)}`); if (!r.ok) { alert(`could not read ${file}`); return; } bundles.push({ ...(await r.json()), file }); }
  show(bundles);
}
function show(bundles) {
  const ok = bundles.filter(b => b && (b.concepts || b.contexts || b.patterns || b.seed));
  if (!ok.length) { alert("That file has no concepts, verbs, patterns or seed: it does not look like a salt bundle."); return; }
  S.M = build(ok); S.sel = null; S.positions = new Map(); S.find = ""; $("find").value = "";
  if (!S.opened) { S.opened = true; fromPlace(); }      // a link opens where it points
  render();
}
async function listed() {
  try {
    const r = await fetch("/api/bundles"); if (!r.ok) return [];
    return (await r.json()).entries ?? [];
  } catch { return []; }
}

// ---------------------------------------------------------------- a small force layout (the graphs here are small)
// Each connected part is laid out in a region of its own, so a small part is not flung to an edge by a large
// one: the largest takes the right, the others stack down the left, and things joined to nothing sit in rows
// along the bottom.
function layout(nodes, edges, { w = 900, h = 600, rounds, key = "" } = {}) {
  rounds ??= 420;
  const cached = S.positions.get(key);
  if (cached && cached.size === nodes.length) return cached;
  const P = new Map(), next = new Map(nodes.map(nd => [nd.id, []]));
  for (const e of edges) if (e.s !== e.o && next.has(e.s) && next.has(e.o)) { next.get(e.s).push(e.o); next.get(e.o).push(e.s); }
  const seen = new Set(), parts = [], loose = [];
  for (const nd of nodes) {
    if (seen.has(nd.id)) continue;
    const part = [], todo = [nd.id]; seen.add(nd.id);
    while (todo.length) { const id = todo.pop(); part.push(id); for (const o of next.get(id)) if (!seen.has(o)) { seen.add(o); todo.push(o); } }
    (part.length > 1 ? parts : loose).push(part);
  }
  parts.sort((a, b) => b.length - a.length);
  const per = Math.max(1, Math.floor((w - 80) / 120)), rows = Math.ceil(loose.length / per), H = loose.length ? h - 24 - rows * 44 : h;
  loose.forEach(([id], i) => P.set(id, { x: 100 + (i % per) * 120, y: H + 34 + Math.floor(i / per) * 44 }));
  const small = parts.slice(1), col = small.length ? Math.min(260, w * 0.24) : 0, count = small.reduce((n, p) => n + p.length, 0);
  if (parts.length) spread(parts[0], { x: col, y: 0, w: w - col, h: H });
  let y = 0;
  for (const part of small) { const ph = Math.max(80, H * (part.length / count)); spread(part, { x: 0, y, w: col, h: Math.min(ph, H - y) }); y += ph; }
  function spread(ids, box) {
    const n = ids.length, k = Math.sqrt((box.w * box.h) / n) * 0.42, cx = box.x + box.w / 2, cy = box.y + box.h / 2, in_ = new Set(ids);
    ids.forEach((id, i) => { const a = (i / n) * Math.PI * 2, r = Math.min(box.w, box.h) * (0.2 + 0.14 * ((i * 7) % 5) / 5); P.set(id, { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), dx: 0, dy: 0 }); });
    const ps = ids.map(id => P.get(id)), es = edges.filter(e => in_.has(e.s) && in_.has(e.o) && e.s !== e.o);
    const mx = Math.min(70, box.w * 0.22), my = Math.min(34, box.h * 0.2);
    for (let it = 0; it < rounds; it++) {
      const t = (box.w / 12) * (1 - it / rounds) + 0.6;
      for (const a of ps) { a.dx = 0; a.dy = 0; }
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        let dx = ps[i].x - ps[j].x, dy = ps[i].y - ps[j].y, d = Math.hypot(dx, dy) || 0.01, f = (k * k) / d;
        dx = (dx / d) * f; dy = (dy / d) * f; ps[i].dx += dx; ps[i].dy += dy; ps[j].dx -= dx; ps[j].dy -= dy;
      }
      for (const e of es) {
        const a = P.get(e.s), b = P.get(e.o);
        let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 0.01, f = (d * d) / k * 0.4;
        dx = (dx / d) * f; dy = (dy / d) * f; a.dx -= dx; a.dy -= dy; b.dx += dx; b.dy += dy;
      }
      for (const a of ps) {
        a.dx += (cx - a.x) * 0.045; a.dy += (cy - a.y) * 0.07;
        const d = Math.hypot(a.dx, a.dy) || 0.01, m = Math.min(d, t);
        a.x = Math.min(box.x + box.w - mx, Math.max(box.x + mx, a.x + (a.dx / d) * m)); a.y = Math.min(box.y + box.h - my, Math.max(box.y + my, a.y + (a.dy / d) * m));
      }
    }
  }
  if (key) S.positions.set(key, P);
  return P;
}

// ---------------------------------------------------------------- drawing a graph in SVG, with pan, zoom and drag
function drawGraph(host, nodes, edges, { key, w = 900, h = 600, rounds, shape, labelEdges = () => true, onPick, picked } = {}) {
  const P = layout(nodes, edges, { w, h, key, rounds });
  const box = host._box ?? [0, 0, w, h];
  host._box = box;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", box.join(" "));
  const pairCount = new Map();
  let out = `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="context-stroke" stroke-width="1.4"/></marker></defs>`;
  const sizes = new Map(nodes.map(nd => [nd.id, shape(nd)]));
  for (const e of edges) {
    const a = P.get(e.s), b = P.get(e.o); if (!a || !b) continue;
    const pk = [e.s, e.o].sort().join("|"), idx = pairCount.get(pk) ?? 0; pairCount.set(pk, idx + 1);
    const col = e.not ? "var(--red)" : (e.hot ? "var(--pink)" : "#6a6a6a"), dash = e.not ? ' stroke-dasharray="5 4"' : "";
    let d, lx, ly;
    if (e.s === e.o) { const r = 26 + idx * 10; d = `M${a.x - 8} ${a.y - 12} C ${a.x - r} ${a.y - r * 2}, ${a.x + r} ${a.y - r * 2}, ${a.x + 8} ${a.y - 12}`; lx = a.x; ly = a.y - r * 1.55; }
    else {
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const bend = (idx === 0 ? 0 : Math.ceil(idx / 2) * 26 * (idx % 2 ? 1 : -1)) * (e.s < e.o ? 1 : -1);
      const ra = sizes.get(e.s).r + 2, rb = sizes.get(e.o).r + 6;
      const x1 = a.x + ux * ra, y1 = a.y + uy * ra, x2 = b.x - ux * rb, y2 = b.y - uy * rb;
      const mx = (x1 + x2) / 2 - uy * bend, my = (y1 + y2) / 2 + ux * bend;
      d = `M${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`; lx = (x1 + 2 * mx + x2) / 4; ly = (y1 + 2 * my + y2) / 4;
    }
    out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${e.hot ? 1.6 : 1}"${dash} marker-end="url(#ah)"/>`;
    if (e.label && labelEdges(e)) out += `<text x="${lx}" y="${ly - 3}" text-anchor="middle" style="fill:${e.not ? "var(--red)" : "var(--blue)"};font-size:${w > 1000 ? (e.hot ? 13 : 11) : 10}px;${e.quiet ? "opacity:.45;" : ""}paint-order:stroke;stroke:#1a1a1a;stroke-width:3px">${esc(e.label)}</text>`;
  }
  for (const nd of nodes) { const p = P.get(nd.id), sh = sizes.get(nd.id); out += `<g data-id="${esc(nd.id)}" transform="translate(${p.x} ${p.y})" style="cursor:pointer">${sh.svg}</g>`; }
  svg.innerHTML = out;
  host.querySelector("svg")?.remove(); host.appendChild(svg);

  // pan, zoom, and dragging a node
  let drag = null;
  const pt = (ev) => { const r = svg.getBoundingClientRect(); const s = Math.max(box[2] / r.width, box[3] / r.height); return { s, x: box[0] + (ev.clientX - r.left - (r.width - box[2] / s) / 2) * s, y: box[1] + (ev.clientY - r.top - (r.height - box[3] / s) / 2) * s }; };
  svg.addEventListener("wheel", (ev) => { ev.preventDefault(); const q = pt(ev), f = ev.deltaY > 0 ? 1.12 : 0.89; box[0] = q.x - (q.x - box[0]) * f; box[1] = q.y - (q.y - box[1]) * f; box[2] *= f; box[3] *= f; svg.setAttribute("viewBox", box.join(" ")); }, { passive: false });
  svg.addEventListener("pointerdown", (ev) => { const g = ev.target.closest("g[data-id]"); const q = pt(ev); drag = { id: g?.dataset.id ?? null, x: ev.clientX, y: ev.clientY, q, moved: false }; svg.setPointerCapture(ev.pointerId); });
  svg.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) > 3) drag.moved = true;
    if (!drag.moved) return;
    const q = pt(ev);
    if (drag.id) { const p = P.get(drag.id); p.x = q.x; p.y = q.y; drawGraph(host, nodes, edges, { key, w, h, rounds, shape, labelEdges, onPick, picked }); }
    else { box[0] -= (ev.clientX - drag.x) * q.s; box[1] -= (ev.clientY - drag.y) * q.s; drag.x = ev.clientX; drag.y = ev.clientY; svg.setAttribute("viewBox", box.join(" ")); }
  });
  svg.addEventListener("pointerup", () => { const d = drag; drag = null; if (d && !d.moved && onPick) onPick(d.id); });
}

// ---------------------------------------------------------------- what is picked
function pick(kind, name) { S.sel = name ? { kind, name } : null; render(); }
function go(kind, name) {
  if (S.layer === "engine" && S.E) {        // within salt's own library, a context is a seeded concept too: show it as the context it is
    if (kind === "seed") kind = S.E.contexts.has(name) ? "context" : "concept";
    S.tab = kind === "context" ? "contexts" : "concepts";
    return pick(kind, name);
  }
  if (kind === "concept") { S.layer = "physics"; S.tab = "concepts"; }
  if (kind === "context") { S.layer = "physics"; S.tab = "contexts"; }
  if (kind === "implication" || kind === "pattern") { S.layer = "physics"; S.tab = "patterns"; }
  if (kind === "seed") { S.layer = "content"; S.sel = { kind, name, type: S.M.things.get(name)?.types[0] ?? null }; return render(); }   // in the table of its first type
  pick(kind, name);
}
const chip = (kind, name, cls) => `<span class="chip ${cls}" data-go="${kind}:${esc(name)}">${esc(name)}</span>`;
const tchip = (n) => cur().concepts.has(n) && !cur().plain.has(n) ? chip("concept", n, "t") : `<span class="chip plain t">${esc(n)}</span>`;
const pchip = (n) => cur().contexts.has(n) ? chip("context", n, "p") : `<span class="chip plain p">${esc(n)}</span>`;
const rchip = (n) => chip("implication", n, "r");
const patchip = (n) => chip("pattern", n, "r");
const some = (names, n = 10) => { const a = [...names]; return a.slice(0, n).map(rchip).join("") + (a.length > n ? `<span class="faint"> and ${a.length - n} more</span>` : ""); };
const xchip = (n) => cur().things.has(n) ? chip("seed", n, "x") : (cur().concepts.has(n) ? tchip(n) : `<span class="chip plain">${esc(n)}</span>`);
const val = (o) => typeof o === "string" && !o.startsWith('"') ? xchip(o) : `<span class="mono">${esc(o)}</span>`;

// ---------------------------------------------------------------- the left list
function renderSide() {
  const M = cur(), list = $("list"), tabs = $("tabs"), f = S.find.toLowerCase();
  const row = (kind, name, note) => `<div class="row${S.sel?.kind === kind && S.sel.name === name ? " on" : ""}" data-pick="${kind}:${esc(name)}"><span>${esc(name)}</span><small>${note ?? ""}</small></div>`;
  const keep = (name) => !f || name.toLowerCase().includes(f);
  tabs.innerHTML = ""; $("find").style.display = "";
  if (S.layer === "runtime") { $("side-title").textContent = "Runtime: a world as it runs"; $("find").style.display = "none"; list.innerHTML = `<div class="row on"><span>Connect an agent</span><small></small></div>`; return; }
  if (lawful()) {
    const engine = S.layer === "engine";
    $("side-title").textContent = engine ? "Engine: what salt is made of" : "Physics: what there can be, and what follows";
    if (engine && S.tab === "patterns") S.tab = "concepts";
    if (!engine && S.tab === "formalism") S.tab = "concepts";
    $("find").style.display = S.tab === "formalism" ? "none" : "";
    tabs.innerHTML = [["concepts", "Concepts"], ["contexts", "Verbs"], engine ? ["formalism", "Formalism"] : ["patterns", "Patterns & implications"]].map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? "on" : ""}">${l}</button>`).join("");
    if (S.tab === "formalism") list.innerHTML = "";
    if (S.tab === "concepts") list.innerHTML = [...M.concepts.values()].filter(t => !M.plain.has(t.name) && keep(t.name)).sort((a, b) => a.name.localeCompare(b.name)).map(t => row("concept", t.name, t.event ? "event" : (t.things.length ? t.things.length : ""))).join("");
    if (S.tab === "contexts") list.innerHTML = [...M.contexts.values()].filter(p => keep(p.name)).sort((a, b) => a.name.localeCompare(b.name)).map(p => row("context", p.name, `${p.subject} → ${p.target}`)).join("");
    // one list: each implication with the pattern it is of and the pattern it generates beneath it, then the
    // patterns no implication uses
    if (S.tab === "patterns") {
      const sub = (name, word) => `<div class="row sub${S.sel?.kind === "pattern" && S.sel.name === name ? " on" : ""}" data-pick="pattern:${esc(name)}"><span>${esc(name)}</span><small>${word}</small></div>`;
      let out = "", from = null;
      for (const r of M.implications) {
        if (!(keep(r.name) || keep(r.of.name) || keep(r.gen.name))) continue;
        if (r.from !== from) { from = r.from; out += `<div class="group">${esc(from)}</div>`; }
        out += row("implication", r.name, r.mints.length ? "makes " + r.mints[0] : "") + sub(r.of.name, "of") + sub(r.gen.name, "generates");
      }
      const alone = [...M.patterns.values()].filter(q => !q.of.length && !q.generates.length && keep(q.name));
      if (alone.length) out += `<div class="group">Patterns on their own</div>` + alone.map(q => row("pattern", q.name, esc(q.from))).join("");
      list.innerHTML = out;
    }
    return;
  }
  $("side-title").textContent = "Content: what is seeded";
  const shown = S.sel?.kind === "seed" ? S.sel.type : S.sel?.kind === "kind" ? S.sel.name : null;
  list.innerHTML = [...M.concepts.values()].filter(t => t.things.length && keep(t.name)).sort((a, b) => b.things.length - a.things.length)
    .map(t => `<div class="row${shown === t.name ? " on" : ""}" data-pick="kind:${esc(t.name)}"><span>${esc(t.name)}</span><small>${t.things.length}</small></div>`).join("");
}

// ---------------------------------------------------------------- the formalism
// The formalism of 29 November 2026: fifty-six lines, asked of the engine on the branch that publishes them.
async function spec52() {
  let F; try { F = await (await fetch("/api/formalism")).json(); } catch { return; }
  const box = $("spec52"); if (!box || !F?.packages) return;
  const part = (name) => `<tr style="cursor:default"><td colspan="3" style="padding-top:14px"><b style="color:#fff">${esc(name)}</b></td></tr>`;
  const row = (l) => `<tr style="cursor:default"><td class="dim" style="width:6%">${l.n}</td><td class="mono" style="color:#fff">${esc(l.text)}</td><td class="mono" style="${l.said ? "" : "opacity:.45"}">${esc(l.as.join(" "))}${l.said ? "" : " &nbsp;(not said)"}</td></tr>`;
  box.innerHTML = `<img class="logo left" src="./salt-logo.png" alt="salt"><h1>The formalism: ${F.count} lines</h1>
    <p class="dim">Lines 1 to 42 and 53 to 56 are the core. Lines 43 to 52 are the assertion package, which an ontology could leave out and Salt cannot. Supersession (53 to 56) was numbered in last, so no earlier line moved. Beside each line is the statement the engine holds for it. The engine's words are the formalism's, every graph holds these lines, and they are read out of the engine as it runs.</p>
    <table><thead><tr><th></th><th>The line</th><th>As the engine holds it</th></tr></thead><tbody>
    ${F.packages.map(p => part(p.name + (p.optional ? " (assertion package)" : "")) + p.lines.map(row).join("")).join("")}</tbody></table>
    <h2>What each verb leaves behind</h2>
    <table><tbody>${F.products.map(p => `<tr style="cursor:default"><td class="mono" style="color:#fff;width:18%">${esc(p.verb)}</td><td class="mono">${esc(p.leaves.join(", "))}</td></tr>`).join("")}</tbody></table>
    <h2>How the Salt Runner evaluates each verb</h2>
    <p class="dim">The lines look alike. What makes the verbs significant distinctions is that the runner evaluates each one differently. To obey the formalism, the engine gives each verb one evaluation, triggered by statements made with that verb, and treats nothing else specially.</p>
    <table><thead><tr><th>Verb</th><th>What the runner does with it</th><th>Keyed to the verb?</th></tr></thead><tbody>
    ${(F.runner ?? []).map(v => `<tr style="cursor:default;vertical-align:top"><td class="mono" style="color:#fff;width:12%">${esc(v.verb)}</td><td>${esc(v.does)}</td><td style="width:38%"><b style="color:${v.keyed === "yes" ? "var(--gold)" : "#fff"}">${esc(v.keyed)}</b>${v.note ? `<div class="dim">${esc(v.note)}</div>` : ""}</td></tr>`).join("")}</tbody></table>
    <h2>Outside the lines</h2>
    <p class="dim">What the engine treats specially with no verb to hang it on, and what has been decided about each.</p>
    <table><tbody>${(F.outside ?? []).map(u => `<tr style="cursor:default;vertical-align:top"><td style="color:#fff;width:22%">${esc(u.what)}</td><td>${esc(u.decided ?? u.found ?? u.question ?? "")}</td></tr>`).join("")}</tbody></table>`;
}

// ---------------------------------------------------------------- the middle
function renderMain() {
  const M = cur(), main = $("main"); main._box = undefined;
  if (S.layer === "engine" && !S.E) { main.innerHTML = `<div class="empty"><div><h1>Salt's own library is not here</h1><p>It is read out of the engine by the explorer's server. Start the explorer with <span class="mono">npm run explore</span> to see it.</p></div></div>`; return; }
  if (S.layer === "engine" && S.tab === "formalism") { main.innerHTML = `<div class="pad" id="spec52"><img class="logo left" src="./salt-logo.png" alt="salt"></div>`; spec52(); return; }
  if (S.layer === "runtime") { main.innerHTML = connectPage(M); return; }
  if (S.layer === "physics" && S.tab === "patterns" && S.sel?.kind === "implication") { const r = M.implications.find(x => x.name === S.sel.name); if (r) return renderImplication(r); }
  if (S.layer === "physics" && S.tab === "patterns" && S.sel?.kind === "pattern") { const q = M.patterns.get(S.sel.name); if (q) return renderPattern(q); }
  if (S.layer === "physics" && S.tab === "patterns") { main.innerHTML = `<div class="empty"><div><h1>${M.patterns.size} patterns, ${M.implications.length} implications</h1><p>A pattern is a shape that may be found in the graph. An implication joins two: wherever the pattern it is <b>of</b> holds, it adds the pattern it <b>generates</b>.</p><p class="faint">Choose one on the left.</p></div></div>`; return; }
  if (lawful()) {
    const tm = conceptMap(M, { is: S.layer === "engine" }), hot = S.sel?.kind === "concept" ? S.sel.name : null;
    const predSel = S.sel?.kind === "context" ? M.contexts.get(S.sel.name) : null;
    main.innerHTML = `<div style="position:absolute;inset:0" id="map"></div><div class="legend"><i style="background:var(--teal)"></i>a concept<i style="background:var(--pink)"></i>an event<i style="background:#8a8a8a"></i>one with seeded concepts &nbsp; scroll to zoom, drag to move</div>`;
    const edges = tm.edges.map(e => ({ s: e.s, o: e.o, label: e.preds.length > 2 ? `${e.preds.slice(0, 2).join(", ")} +${e.preds.length - 2}` : e.preds.join(", "), hot: hot ? (e.s === hot || e.o === hot) : (predSel ? e.preds.includes(predSel.name) : false) }))
      .map(e => ({ ...e, quiet: !e.hot && !!(hot || predSel) }));
    drawGraph($("map"), tm.nodes, edges, { key: `concepts/${S.layer}`, w: S.layer === "engine" ? 760 : 1200, h: S.layer === "engine" ? 520 : 820,
      shape: (nd) => { const r = 6 + Math.min(12, nd.weight * 0.9), on = nd.id === hot; const col = nd.event ? "var(--pink)" : (nd.things ? "#8a8a8a" : "var(--teal)");
        return { r: r + 2, svg: `<circle r="${r}" fill="${col}" fill-opacity="${on ? 1 : 0.75}" stroke="${on ? "#fff" : "none"}" stroke-width="2"/><text y="${r + 15}" text-anchor="middle" style="font-size:14px;${on ? "fill:#fff;font-weight:600" : ""};paint-order:stroke;stroke:#1e1e1e;stroke-width:3px">${esc(nd.label)}</text>` }; },
      onPick: (id) => pick("concept", id) });
    return;
  }
  // content
  const tname = S.sel?.kind === "kind" ? S.sel.name : S.sel?.kind === "seed" ? S.sel.type : null;
  if (!tname) { main.innerHTML = `<div class="empty"><div><h1>${M.things.size} seeded concepts, ${M.triples.length} seeded triples</h1><p>Choose a concept on the left to see everything seeded as one, as a table.</p></div></div>`; return; }
  const tb = table(M, tname);
  main.innerHTML = `<div class="pad" style="max-width:none"><h1>${esc(tname)} <span class="faint" style="font-weight:400">${tb.rows.length}</span></h1>
    <table><thead><tr><th>${esc(tname)}</th>${tb.columns.map(c => `<th class="mono">${esc(c)}</th>`).join("")}</tr></thead><tbody>
    ${tb.rows.map(r => `<tr data-pick="seed:${esc(r.name)}|${esc(tname)}" class="${S.sel?.kind === "seed" && S.sel.name === r.name ? "on" : ""}"><td>${esc(r.name)}</td>${tb.columns.map(c => `<td>${(r.cells[c] ?? []).map(v => esc(v)).join(", ")}</td>`).join("")}</tr>`).join("")}
    </tbody></table></div>`;
}

// One pattern, drawn. Returns what in it is worked out, to be written out beneath.
function drawPattern(host, pat, key) {
  const g = patternGraph(pat);
  drawGraph(host, g.nodes, g.edges.map(e => ({ ...e, label: e.pred })), { key, w: 560, h: 420, rounds: 500,
      shape: (nd) => {
        const label = nd.kind === "var" ? (nd.type ? `${nd.name}: ${nd.type}` : nd.name) : nd.name;
        const lines = nd.attrs.map(a => `${a.not ? "NOT " : ""}${a.pred} = ${a.text}`);
        const w = Math.max(40, Math.max(label.length * 6.6, ...lines.map(l => l.length * 5.6)) + 18), h = 24 + lines.length * 13 + (lines.length ? 4 : 0);
        const stroke = nd.minted ? "var(--gold)" : nd.kind === "const" ? "var(--pink)" : "var(--teal)";
        const fill = nd.minted ? "#3a3620" : nd.kind === "const" ? "var(--pink-bg)" : "#1f3632";
        return { r: Math.max(18, Math.min(w, h + 30) / 2), svg: `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${nd.kind === "var" ? 10 : 3}" fill="${fill}" stroke="${stroke}" stroke-width="${nd.minted ? 2 : 1}"/><text y="${-h / 2 + 16}" text-anchor="middle" style="font-weight:600">${esc(label)}</text>`
          + nd.attrs.map((a, i) => `<text y="${-h / 2 + 32 + i * 13}" text-anchor="middle" style="font-size:10px;fill:${a.not ? "var(--red)" : "var(--blue)"}">${esc(lines[i])}</text>`).join("") + (nd.minted ? `<text y="${-h / 2 - 4}" text-anchor="middle" style="font-size:9px;fill:var(--gold)">new</text>` : "") };
      },
      onPick: (id) => { const nd = g.nodes.find(n => n.id === id); if (!nd) return; if (nd.kind === "var" && nd.type && cur().concepts.has(nd.type)) go("concept", nd.type); else if (nd.kind === "const" && S.M.things.has(nd.name)) go("seed", nd.name); } });
  return g.notes;
}
function renderImplication(r) {
  const main = $("main");
  main.innerHTML = `<div class="pad" style="max-width:none"><h1>${esc(r.name)} <span class="faint" style="font-weight:400">${esc(r.from)}</span></h1>
    <p class="dim">An implication: one pattern implies another. Wherever the pattern on the left is observed, the Salt Runner realizes the pattern on the right, once. The rule is the implies statement itself; <b>${esc(r.name)}</b> is only its label. A dashed red line is a NOT: nothing is found there. A gold node is newly named, under the runner. Two placeholders may be one thing unless the pattern says <span class="mono">a isn't b</span>.</p>
    <div class="panes"><div class="pane" id="g-of"><label>Of &nbsp;<span data-go="pattern:${esc(r.of.name)}" style="cursor:pointer;color:var(--gold);text-transform:none;letter-spacing:0">${esc(r.of.name)}</span></label></div><div class="pane" id="g-gen"><label>Generates &nbsp;<span data-go="pattern:${esc(r.gen.name)}" style="cursor:pointer;color:var(--gold);text-transform:none;letter-spacing:0">${esc(r.gen.name)}</span></label></div></div>
    <div id="notes"></div>
    ${written(`${text(r.of)}\n  =>\n${text(r.gen)}`, implicationCypher(r))}
    ${cypherBlock(cypherOf(r.name, r.of.body, r.gen.body))}</div>`;
  auraRow(r);
  const notes = [...drawPattern($("g-of"), r.of, `${r.name}/of`), ...drawPattern($("g-gen"), r.gen, `${r.name}/gen`)];
  if (notes.length) $("notes").innerHTML = `<h2>Worked out (ƒ)</h2>${[...new Set(notes)].map(n => `<pre class="mono">${esc(n)}</pre>`).join("")}`;
}
// ---- the rule in Aura: where its pattern was found, what it made, and both with each firing between. A firing in
// Aura names its rule by the implication's statement id; /api/aura says what that is, and where Aura is.
const AURA = {};
async function auraFor(id) { return (AURA[id] ??= fetch("/api/aura?bundle=" + encodeURIComponent(id)).then(r => r.json()).catch(() => ({}))); }
function auraQuery(world, rid, name, what) {
  const head = `MATCH (f:Firing {world: '${world}', rule: '${rid}'})`;
  if (what === "of") return `// ${name}: everywhere its pattern was found and fired on: the statements each firing rested on\n${head}\nMATCH (f)-[sp:SALT_PREMISE]->(p:Relationship)-[e:SALT_OF|SALT_TO]->(c)\nRETURN f, sp, p, e, c LIMIT 2000`;
  if (what === "gen") return `// ${name}: everything the implication made, statement by statement, each with its firing\n${head}\nMATCH (m:Relationship)-[b:SALT_BY]->(f)\nMATCH (m)-[e:SALT_OF|SALT_TO]->(c)\nRETURN f, b, m, e, c LIMIT 2000`;
  return `// ${name}: each firing between what it rested on and what it made\n${head}\nOPTIONAL MATCH (f)-[sp:SALT_PREMISE]->(p:Relationship)-[pe:SALT_OF|SALT_TO]->(pc)\nOPTIONAL MATCH (m:Relationship)-[b:SALT_BY]->(f)\nOPTIONAL MATCH (m)-[me:SALT_OF|SALT_TO]->(mc)\nRETURN f, sp, p, pe, pc, b, m, me, mc LIMIT 2000`;
}
async function auraRow(r) {
  const open = new URLSearchParams(location.search).get("open") || "", id = /\bdeid\b/.test(open) ? "deid" : null;
  const main = $("main"); if (!id || !main) return;
  const at = main.querySelector(".pad"), row = document.createElement("div"); row.className = "aura-row"; row.style.cssText = "margin:10px 0 4px;font-size:13px"; at.insertBefore(row, at.querySelector(".panes"));
  const info = await auraFor(id), rid = info.rules?.[r.name];
  if (!rid) { row.innerHTML = `<span class="faint">In Aura: this rule's firings are not published.</span>`; return; }
  if (!info.aura) { row.innerHTML = `<span class="faint">In Aura: start the hub (start.ps1) with Aura in .env, then reload, to open this rule's instances in Aura.</span>`; return; }
  const url = (q) => "https://browser.neo4j.io/?connectURL=" + encodeURIComponent("neo4j+s://" + info.aura.host) + (info.aura.db ? "&db=" + encodeURIComponent(info.aura.db) : "") + "&cmd=edit&arg=" + encodeURIComponent(q);
  const a = (what, label) => `<a href="${url(auraQuery(info.world, rid, r.name, what))}" target="saltaura" rel="noopener" style="color:var(--gold);margin-right:14px;text-decoration:none" title="Neo4j Browser on Aura, with the query in the editor">${label} ↗</a>`;
  row.innerHTML = `<span class="faint" style="margin-right:10px">In Aura:</span>${a("of", "instances of the pattern")}${a("gen", "instances of the implication")}${a("both", "both, with each firing")}`;
}
function renderPattern(q) {
  const main = $("main");
  main.innerHTML = `<div class="pad" style="max-width:none"><h1>${esc(q.name)} <span class="faint" style="font-weight:400">${esc(q.from)}</span></h1>
    <p class="dim">A pattern: a shape that may be found in the graph. A dashed red line is a NOT. A gold node is made new.</p>
    <div class="pane" id="g-pat" style="height:480px"></div><div id="notes"></div>
    ${written(text(q), patternCypher(q, { generates: q.generates.length > 0 && !q.of.length, known: new Set(q.generates.flatMap(n => S.M.implications.find(r => r.name === n)?.of.clauses ?? []).filter(c => !c.not && !c.mint).flatMap(c => [c.s, c.o]).filter(t => t?.kind === "var").map(t => t.name)) }))}
    ${q.generates.length && !q.of.length ? `<p class="dim">A pattern an implication generates is not a query. It is what salt adds for each row its implication finds: see ${q.generates.map(rchip).join("")}</p>` : cypherBlock(cypherOf(q.name, q.body, []), { generates: false })}</div>`;
  const notes = drawPattern($("g-pat"), q, `pattern/${q.name}`);
  if (notes.length) $("notes").innerHTML = `<h2>Worked out (\u0192)</h2>${[...new Set(notes)].map(n => `<pre class="mono">${esc(n)}</pre>`).join("")}`;
}
function text(pat) { return pat.clauses.map(c => c.cond ? `  ${c.words ?? c.text}` : c.mint ? `  MINT ${c.s.text}` : `  ${c.not ? "NOT " : ""}${c.s.text}  ${c.p}  ${c.o.text}${c.by ? `   (said by ${c.by})` : ""}`).join("\n"); }

// ---------------------------------------------------------------- the right: details of what is picked
function renderInsp() {
  const M = cur(), el = $("insp"), sel = S.sel;
  if (!sel) { const c = summary(M); el.innerHTML = `<h3>${esc(M.name)}</h3><p class="dim">${c.concepts} concepts, ${c.contexts} verbs, ${c.patterns} patterns, ${c.implications} implications, ${c.seeded} seeded concepts, ${c.triples} seeded triples.</p><p class="faint">Pick anything to see what is said of it, and which implications read and write it.</p>
    ${S.layer === "engine" ? "" : `<h4>How it extends the formalism</h4><div class="dim">When this is loaded, each of its ${c.contexts} verbs is said to specify is. A statement made with one is then an existence, and an assertion with an author.</div>
    ${(M.formalism ?? []).length ? `<div class="dim" style="margin-top:8px">Lines of its own:</div>${M.formalism.map(f => `<div class="tri mono">${esc(f.line)}</div>`).join("")}` : `<div class="faint" style="margin-top:8px">It carries no lines of its own: none of its verbs has a noun yet.</div>`}`}`; return; }
  if (sel.kind === "concept" || sel.kind === "kind") {
    const t = M.concepts.get(sel.name); if (!t) { el.innerHTML = ""; return; }
    el.innerHTML = `<h3>${esc(t.name)}</h3><div class="dim">${t.event ? "An event: held to its own time. " : ""}${t.declared ? `Declared by ${esc(t.from ?? "")}.` : "Not declared as a concept; named by a context or by something seeded."}</div>
      <h4>Said of it</h4>${t.out.length ? t.out.map(p => `<div class="tri">${pchip(p.name)} → ${tchip(p.target)}</div>`).join("") : '<span class="faint">nothing</span>'}
      <h4>Said to it</h4>${t.in.length ? t.in.map(p => `<div class="tri">${tchip(p.subject)} ${pchip(p.name)}</div>`).join("") : '<span class="faint">nothing</span>'}
      <h4>Implications that make one</h4>${[...t.minted].map(rchip).join("") || '<span class="faint">none</span>'}
      <h4>Implications that read it</h4>${[...t.reads].map(rchip).join("") || '<span class="faint">none</span>'}
      <h4>Implications that write about it</h4>${[...t.writes].map(rchip).join("") || '<span class="faint">none</span>'}
      <h4>Seeded concepts that are one (${t.things.length})</h4>${t.things.slice(0, 40).map(n => chip("seed", n, "x")).join("")}${t.things.length > 40 ? `<div class="faint">and ${t.things.length - 40} more: see Content</div>` : ""}`;
    return;
  }
  if (sel.kind === "context") {
    const p = M.contexts.get(sel.name); if (!p) { el.innerHTML = ""; return; }
    el.innerHTML = `<h3 class="mono">${esc(p.name)}</h3><div class="dim">Declared by ${esc(p.from)}.</div>
      <h4>Joins</h4>${p.forms.map(f => `<div class="tri">${tchip(f.subject)} → ${tchip(f.target)}</div>`).join("")}
      <h4>Implications that read it</h4>${[...p.reads].map(rchip).join("") || '<span class="faint">none</span>'}
      <h4>Implications that write it</h4>${[...p.writes].map(rchip).join("") || '<span class="faint">none</span>'}
      <h4>Seeded triples</h4><div class="dim">${p.said} said with it.</div>${M.triples.filter(t => t.p === p.name).slice(0, 12).map(t => `<div class="tri">${xchip(t.s)} → ${val(t.o)}</div>`).join("")}`;
    return;
  }
  if (sel.kind === "pattern") {
    const q = M.patterns.get(sel.name); if (!q) { el.innerHTML = ""; return; }
    el.innerHTML = `<h3>${esc(q.name)}</h3><div class="dim">A pattern in ${esc(q.from)}.</div>
      <h4>The pattern an implication is of</h4>${q.of.map(rchip).join("") || '<span class="faint">none</span>'}
      <h4>The pattern an implication generates</h4>${q.generates.map(rchip).join("") || '<span class="faint">none</span>'}
      ${!q.of.length && !q.generates.length ? '<p class="dim">No implication uses this pattern. It stands on its own, for whoever reads the graph to look for.</p>' : ""}
      <h4>Clauses</h4><div class="dim">${q.clauses.length}, of which ${q.clauses.filter(c => c.not).length} NOT and ${q.clauses.filter(c => c.mint).length} MINT.</div>`;
    return;
  }
  if (sel.kind === "implication") {
    const r = M.implications.find(x => x.name === sel.name); if (!r) { el.innerHTML = ""; return; }
    el.innerHTML = `<h3>${esc(r.name)}</h3><div class="dim">An implication in ${esc(r.from)}.</div>
      <h4>Of</h4>${patchip(r.of.name)}<h4>Generates</h4>${patchip(r.gen.name)}
      <h4>Makes new</h4>${r.mints.map(tchip).join("") || '<span class="faint">nothing: it only says more of what is there</span>'}
      <h4>Concepts it touches</h4>${[...r.types].map(tchip).join("")}
      <h4>Fed by</h4><div class="faint" style="margin-bottom:2px">implications that write something this one reads</div>${some(r.fedBy) || '<span class="faint">none: it starts from what happens</span>'}
      <h4>Feeds</h4>${some(r.feeds) || '<span class="faint">none</span>'}
      <h4>Stops</h4><div class="faint" style="margin-bottom:2px">implications waiting on a NOT that this one makes false</div>${some(r.stops, 6) || '<span class="faint">none</span>'}
      <h4>Reads</h4>${[...r.reads].map(k => `<span class="chip plain p">${esc(k)}</span>`).join("")}
      <h4>Must not be there</h4>${[...r.nots].map(k => `<span class="chip plain" style="color:var(--red)">${esc(k)}</span>`).join("") || '<span class="faint">nothing</span>'}
      <h4>Writes</h4>${[...r.writes].map(k => `<span class="chip plain p">${esc(k)}</span>`).join("")}`;
    return;
  }
  if (sel.kind === "seed") {
    const th = M.things.get(sel.name); if (!th) { el.innerHTML = ""; return; }
    el.innerHTML = `<h3>${esc(th.name)}</h3><div>${th.types.map(tchip).join("")}</div><div class="dim">Seeded by ${esc(th.from)}.</div>
      <h4>Said of it (${th.out.length})</h4>${th.out.map(t => `<div class="tri">${pchip(t.p)} → ${val(t.o)}</div>`).join("") || '<span class="faint">nothing</span>'}
      <h4>Said to it (${th.in.length})</h4>${th.in.slice(0, 60).map(t => `<div class="tri">${xchip(t.s)} ${pchip(t.p)}</div>`).join("") || '<span class="faint">nothing</span>'}${th.in.length > 60 ? `<div class="faint">and ${th.in.length - 60} more</div>` : ""}`;
  }
}

// ---------------------------------------------------------------- putting it together
function place() { return "#" + [S.layer, S.tab, S.sel ? `${S.sel.kind}:${S.sel.name}${S.sel.type ? "|" + S.sel.type : ""}` : ""].map(encodeURIComponent).join("/"); }
function fromPlace() {
  const [layer, tab, sel] = location.hash.slice(1).split("/").map(decodeURIComponent);
  if (["engine", "physics", "content", "runtime"].includes(layer)) S.layer = layer;
  if (layer === "rule") S.layer = "physics";                // what the layer was called before
  if (tab === "links" || tab === "verbs") S.tab = "contexts"; else if (["concepts", "contexts", "patterns", "formalism"].includes(tab)) S.tab = tab;
  if (tab === "implications") S.tab = "patterns";      // an older link
  const n = new URLSearchParams(location.search).get("notation"); if (n === "cypher" || n === "salt") S.notation = n;
  if (sel) { const i = sel.indexOf(":"), [name, type] = sel.slice(i + 1).split("|"); S.sel = { kind: sel.slice(0, i), name, ...(type ? { type } : {}) }; }
}
function render() {
  if (S.M && location.hash !== place()) history.replaceState(null, "", place());
  for (const b of document.querySelectorAll("#rail button")) b.classList.toggle("on", b.dataset.layer === S.layer);
  if (!S.M) {
    $("side-title").textContent = ""; $("tabs").innerHTML = ""; $("list").innerHTML = ""; $("insp").innerHTML = ""; $("find").style.display = "none";
    $("main").innerHTML = `<div class="empty"><div><img class="logo" src="./salt-logo.png" alt="salt"><h1>Open a salt</h1><p>Drop a <span class="mono">.salt.json</span> bundle here, or use Open file below. Open a bundle and its overlays together to see them as one.</p></div></div>`;
    $("st-name").textContent = "no salt open"; $("st-counts").textContent = ""; return;
  }
  const c = summary(S.M);
  $("st-name").textContent = S.M.name; $("st-counts").textContent = `${c.concepts} concepts · ${c.contexts} verbs · ${c.patterns} patterns · ${c.implications} implications · ${c.seeded} seeded concepts · ${c.triples} seeded triples`;
  renderSide(); renderMain(); renderInsp();
  document.querySelector("#list .row.on")?.scrollIntoView({ block: "nearest" });
}

document.addEventListener("click", (ev) => {
  const notation = ev.target.closest("[data-notation]")?.dataset.notation;
  if (notation) { S.notation = notation; try { localStorage.setItem("salt-explorer-notation", notation); } catch { /* it lasts for this visit */ } const y = $("main").scrollTop; render(); $("main").scrollTop = y; return; }
  const layer = ev.target.closest("#rail button")?.dataset.layer; if (layer) { S.layer = layer; S.sel = null; S.find = ""; $("find").value = ""; return render(); }
  const tab = ev.target.closest("#tabs button")?.dataset.tab; if (tab) { S.tab = tab; S.sel = null; S.find = ""; $("find").value = ""; return render(); }
  const g = ev.target.closest("[data-go]")?.dataset.go; if (g) { const i = g.indexOf(":"); return go(g.slice(0, i), g.slice(i + 1)); }
  const p = ev.target.closest("[data-pick]")?.dataset.pick;
  if (p) { const i = p.indexOf(":"), kind = p.slice(0, i), rest = p.slice(i + 1); if (kind === "seed") { const [name, type] = rest.split("|"); S.sel = { kind, name, type }; return render(); } return pick(kind, rest); }
});
$("find").addEventListener("input", (ev) => { S.find = ev.target.value; renderSide(); });
$("st-open").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", (ev) => { if (ev.target.files.length) openFiles([...ev.target.files]); ev.target.value = ""; });
addEventListener("dragover", (ev) => { ev.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", (ev) => { if (!ev.relatedTarget) document.body.classList.remove("drop"); });
addEventListener("drop", (ev) => { ev.preventDefault(); document.body.classList.remove("drop"); if (ev.dataTransfer.files.length) openFiles([...ev.dataTransfer.files]); });

try { const r = await fetch("/api/engine"); if (r.ok) S.E = build([await r.json()], { plain: new Set() }); } catch { /* opened without its server: the engine layer says so */ }
const entries = await listed();
const sel = $("st-pick");
if (entries.length) {
  sel.innerHTML = entries.map((e, i) => `<option value="${i}">${esc(e.label)}</option>`).join("");
  sel.addEventListener("change", () => openListed(entries[Number(sel.value)]));
  const want = new URLSearchParams(location.search).get("open");
  const first = Math.max(0, entries.findIndex(e => want ? e.label === want : e.files.length > 1));
  sel.value = String(first); await openListed(entries[first]);
} else { sel.style.display = "none"; render(); }
window.saltExplorer = { S, go };
