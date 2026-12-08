// A page to read a comparison run case by case. node scripts/deid-report.mjs demo/deid/runs/compare-<stamp>.json [--out file.html]
import { readFileSync, writeFileSync } from "node:fs";
const { score, settle, loadCorpus } = await import("../demo/deid/arms.mjs");
import { drafts } from "../demo/deid/reader.mjs";
import { CLAUSES, bundle } from "../demo/deid/deid.physics.mjs";
import { translate } from "../engine/cypher-rules.mjs";
const argv = process.argv.slice(2), file = argv.find(a => !a.startsWith("--")), arg = (k, d) => { const i = argv.indexOf("--" + k); return i < 0 ? d : argv[i + 1]; };
const r = JSON.parse(readFileSync(file, "utf8")), D = drafts(), ARMS = ["bare", "rag", "stockrag", "salt", "stocksalt", "graphrag", "both"];   // the five in the race first; the harness's own GraphRAG prompt, with and without salt, after
const LABEL = { bare: "Bare (whole corpus)", rag: "RAG", graphrag: "GraphRAG (our prompt)", stockrag: "GraphRAG (stock, neo4j-graphrag)", stocksalt: "GraphRAG (stock) + Salt", salt: "Salt", both: "GraphRAG + Salt (our reader)" };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9@.]+/g, " ").trim();
const overlaps = (a, b) => { a = norm(a); b = norm(b); return !!(a && b && (a.includes(b) || b.includes(a))); };
const clausePath = (s) => String(s).replace(/§|\s/g, "");
const cfrMatch = (reported, goldName) => { const g = CLAUSES[goldName]?.cfr ?? "", x = clausePath(reported); return !!x && (g.startsWith(x) || x.startsWith(g)); };

// mark the gold spans in the draft text
function marked(d) {
  let t = d.text, spans = d.gold.observations.map(o => ({ v: o.value, cls: o.violation ? "gold-v" : "gold-ok", title: o.violation ? `${o.type} → ${CLAUSES[o.violation]?.cfr}${o.why ? " — " + o.why : ""}` : `${o.type} — not a violation${o.why ? ": " + o.why : ""}` }));
  spans.sort((a, b) => b.v.length - a.v.length);
  const parts = []; let i = 0;
  while (i < t.length) { let best = null; for (const s of spans) { const at = t.indexOf(s.v, i); if (at >= 0 && (!best || at < best.at)) best = { ...s, at }; }
    if (!best) { parts.push(esc(t.slice(i))); break; }
    parts.push(esc(t.slice(i, best.at)), `<mark class="${best.cls}" title="${esc(best.title)}">${esc(best.v)}</mark>`); i = best.at + best.v.length; }
  return parts.join("");
}
// classify each reported violation of one result against gold
function judge(d, violations) {
  const gold = d.gold.observations.map(o => ({ ...o, hit: null })), used = new Set(), exact = (a, b) => norm(a) === norm(b);
  for (const pass of [(g, v) => exact(g.value, v.span), (g, v) => overlaps(g.value, v.span) && (!g.violation || cfrMatch(v.clause, g.violation)), (g, v) => overlaps(g.value, v.span)])
    for (const g of gold) { if (g.hit) continue; const i = violations.findIndex((v, j) => !used.has(j) && pass(g, v)); if (i >= 0) { g.hit = i; used.add(i); } }
  const verdict = violations.map(() => ({ cls: "false", note: "nothing in gold" }));
  for (const g of gold) if (g.hit !== null) { const v = violations[g.hit]; verdict[g.hit] = !g.violation ? { cls: "false", note: `not a violation: ${g.why ?? ""}` } : !/^\d{3}\.\d{3}/.test(clausePath(v.clause)) ? { cls: "unsupported", note: "not a CFR clause" } : cfrMatch(v.clause, g.violation) ? { cls: "right", note: "" } : { cls: "wrong", note: `gold: ${CLAUSES[g.violation].cfr}` }; }
  violations.forEach((v, j) => { if (used.has(j)) return; const g = gold.find(x => overlaps(x.value, v.span)); if (g && g.hit !== null && g.violation && cfrMatch(v.clause, g.violation)) verdict[j] = { cls: "dup", note: "reported twice" }; else if (g && !g.violation) verdict[j] = { cls: "false", note: `not a violation: ${g.why ?? ""}` }; });
  const missed = gold.filter(x => x.violation && !(x.hit !== null && cfrMatch(violations[x.hit].clause, x.violation)));
  return { verdict, missed };
}
const totals = {};
for (const x of r.results) { const s = score(D.find(d => d.id === x.draft), x.violations); const t = (totals[x.arm] ??= { expected: 0, right: 0, falsePos: 0, missed: 0 }); t.expected += s.expected; t.right += s.right; t.falsePos += s.falsePos + s.unsupported; t.missed += s.missed.length; }
const q = (t) => t.expected ? Math.round(100 * Math.max(0, t.right - t.falsePos) / t.expected) : 0;

// ---- the rules: every implication, what it watches and what it mints, how it reads in salt and in Cypher, and how often it fired in this run
const B = bundle({ cypher: true }), bodies = new Map(B.patterns.map(p => [p.name, p.body]));
const tok = (t) => Array.isArray(t) ? `(${t.join(" ")})` : typeof t === "object" && t ? `{by: ${t.by}}` : String(t);
const line = (c) => c.map(tok).join(" ");
let CORP = null; try { CORP = loadCorpus(); } catch { /* no corpus: the regulation text is left out */ }
// the regulation's own words for a clause: the CFR paragraph (with its parent, so "(A) Names;" reads under "(2)(i) The following identifiers…") and the guidance sections that gloss it
function clauseWords(name) { const c = CLAUSES[name]; if (!c || !CORP) return null;
  const para = CORP.byId.get(c.cfr), parent = para && CORP.parentOf.get(para.id), ptext = parent && CORP.byId.get(parent)?.text;
  return { cfr: c.cfr, paragraph: para?.text ?? null, parent: ptext ?? null, guidance: (c.guidance || []).map(g => CORP.guidById.get(g)).filter(Boolean).map(g => ({ id: g.id, title: g.title, text: g.text })) }; }
const RULES = B.implications.map(i => { const of = bodies.get(i.of), gen = bodies.get(i.generates);
  const watches = [...new Set(of.flatMap(c => (c[0] === "NOT" ? c.slice(1) : c).filter(t => typeof t === "string" && !t.includes(":") && !["NOT", "LT", "MINT"].includes(t))))];
  const clause = gen.find(c => c[1] === "VIOLATES")?.[2] ?? null;
  let cypher = ""; try { cypher = translate(i.name, of, gen, "ocr").match; } catch (e) { cypher = `(not translated: ${e.message})`; }
  return { name: i.name, plain: i.plain || "", of: of.map(line), gen: gen.map(line), watches, clause, cfr: clause ? CLAUSES[clause]?.cfr : null, words: clause ? clauseWords(clause) : null, cypher, fired: 0, cases: {} }; });
const RULE = new Map(RULES.map(r => [r.name, r]));
// re-settle every salt result (deterministic) to know which rules fired for which draft
const firedIn = {};   // `${arm}|${draft}|${run}` -> [{rule, span}]
for (const x of r.results) if (x.observations) { const d = D.find(d => d.id === x.draft); const vs = settle(d, x.observations); firedIn[`${x.arm}|${x.draft}|${x.run}`] = vs;
  for (const v of vs) { const R = RULE.get(v.rule); if (!R) continue; R.fired++; (R.cases[x.draft] ??= 0); R.cases[x.draft]++; } }
const GRAPH = { nodes: [...RULES.map(r => ({ id: r.name, kind: "rule", fired: r.fired })), ...[...new Set(RULES.flatMap(r => r.watches))].map(w => ({ id: w, kind: CLAUSES[w] ? "clause" : "type" })), ...[...new Set(RULES.map(r => r.clause).filter(Boolean))].filter(c => !RULES.some(r => r.watches.includes(c))).map(c => ({ id: c, kind: "clause" }))],
  links: RULES.flatMap(r => [...r.watches.map(w => ({ source: r.name, target: w, kind: CLAUSES[w] ? "threshold" : "watches" })), ...(r.clause ? [{ source: r.name, target: r.clause, kind: "mints" }] : [])]) };
let html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>De-identification comparison — ${esc(r.when)}</title><style>
body{margin:0;background:#f6f7f9;color:#1e242c;font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif}#topnav{display:flex;gap:4px;align-items:center;padding:6px 14px;background:#1e242c;color:#c3cbd4;font-size:12px}#topnav a{color:#e8ecf0;text-decoration:none;padding:3px 9px;border-radius:5px}#topnav a:hover{background:#2e3640}#topnav a.here{background:#3a9b5c;color:#fff}#topnav .brand{font-weight:600;color:#fff;margin-right:8px}#topnav .sep{color:#4c5663;margin:0 4px}
header{padding:18px 28px;background:#fff;border-bottom:1px solid #e3e6ea}h1{margin:0;font-size:18px}h1 small{font-weight:400;color:#6b7482;margin-left:12px}
table.sum{border-collapse:collapse;margin-top:10px}table.sum td,table.sum th{padding:4px 12px;text-align:right;border-bottom:1px solid #eceef1}table.sum th:first-child,table.sum td:first-child{text-align:left}
.case{margin:22px 28px;background:#fff;border:1px solid #e3e6ea;border-radius:10px;overflow:hidden}.case h2{margin:0;padding:12px 18px;font-size:15px;background:#fbfbfc;border-bottom:1px solid #eceef1}.case h2 small{color:#6b7482;font-weight:400;margin-left:10px}
.text{padding:14px 18px;white-space:pre-wrap;border-bottom:1px solid #eceef1;max-width:900px;line-height:1.7}
mark.gold-v{background:#ffe3b3;border-bottom:2px solid #e09a1e;padding:0 2px;border-radius:2px}mark.gold-ok{background:#dff3e4;border-bottom:2px solid #3a9b5c;padding:0 2px;border-radius:2px}
.traps{padding:8px 18px;color:#6b7482;font-size:12.5px;border-bottom:1px solid #eceef1}.traps b{color:#1e242c}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:0}.arm{padding:10px 14px;border-right:1px solid #eceef1;min-width:0}.arm:last-child{border-right:0}.arm h3{margin:0 0 6px;font-size:13px}.arm h3 span{float:right;font-weight:400;color:#6b7482}
.run{margin:6px 0 10px}.run .rl{font-size:11px;color:#8a93a0;text-transform:uppercase;letter-spacing:.04em}
.v{display:flex;gap:6px;align-items:baseline;font-size:12.5px;padding:2px 0}.v i{width:8px;height:8px;border-radius:50%;flex:none;position:relative;top:-1px}
.right i{background:#3a9b5c}.false i{background:#d8433b}.wrong i{background:#e09a1e}.unsupported i{background:#8e44ad}.dup i{background:#b8c0ca}.missed i{background:#fff;border:2px solid #d8433b;width:5px;height:5px}
.v .sp{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;background:#f1f3f5;padding:0 4px;border-radius:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46%}.v .cl{color:#6b7482;font-size:11.5px;white-space:nowrap}.v .why{color:#8a93a0;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v.false .why,.v.wrong .why{color:#b0413a}.key{padding:0 28px;color:#6b7482;font-size:12.5px}.key i{display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 4px 0 12px}
.obs{margin-top:6px;font-size:11.5px;color:#8a93a0}.obs summary{cursor:pointer}.obs div{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px}
.applied{margin-top:8px;font-size:11.5px}.applied b{color:#6b7482;font-weight:600}.applied a{display:inline-block;margin:2px 4px 0 0;padding:1px 6px;border-radius:10px;background:#e8f5ec;color:#246b3c;text-decoration:none;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px}.applied a:hover{background:#cfead8}
#rules{margin:22px 28px;background:#fff;border:1px solid #e3e6ea;border-radius:10px;overflow:hidden}#rules h2{margin:0;padding:12px 18px;font-size:15px;background:#fbfbfc;border-bottom:1px solid #eceef1}
#rules .wrap{display:grid;grid-template-columns:300px 1fr 420px;height:560px}#rlist{overflow:auto;border-right:1px solid #eceef1}#rlist div{padding:6px 12px;border-bottom:1px solid #f1f3f5;cursor:pointer;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;display:flex;justify-content:space-between}#rlist div:hover{background:#f6f7f9}#rlist div.on{background:#e8f0fb}#rlist div span{color:#8a93a0;font-family:-apple-system,Segoe UI,sans-serif;font-size:11px}#rlist div.quiet{color:#9aa3ae}
#rgraph{position:relative}#rgraph svg{width:100%;height:100%}#rgraph text{font-size:10px;pointer-events:none;fill:#1e242c}
#rdetail{overflow:auto;padding:12px 16px;border-left:1px solid #eceef1;font-size:12.5px}#rdetail h3{margin:0 0 6px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px}#rdetail pre{background:#f6f7f9;border:1px solid #eceef1;border-radius:6px;padding:8px 10px;font-size:11px;white-space:pre-wrap;margin:6px 0 12px}#rdetail .plain{margin:6px 0 10px;padding:8px 10px;background:#fff8e6;border:1px solid #f3dca0;border-radius:6px;line-height:1.5}#rdetail .reg{margin:10px 0}#rdetail .reg summary{cursor:pointer;color:#345;font-weight:600;font-size:12px}#rdetail .par{margin:6px 0 4px 8px;padding-left:8px;border-left:3px solid #e3e6ea;font-size:12px;line-height:1.5;white-space:pre-wrap;max-height:260px;overflow:auto}#rdetail .seg{margin:8px 0}#rdetail .seg button{font:inherit;font-size:11px;padding:2px 8px;border:1px solid #cfd5dc;background:#fff;border-radius:4px;cursor:pointer}#rdetail .seg button.on{background:#1e242c;color:#fff;border-color:#1e242c}
</style><script>${readFileSync(new URL("../demo/deid/vendor/d3.v7.min.js", import.meta.url), "utf8").replace(/<\/script/g, "<\\/script")}</script></head><body><nav id="topnav"><a class="brand" href="http://127.0.0.1:4949/hub" style="color:#fff">De-identification · Salt on Neo4j</a><a href="http://127.0.0.1:4949/hub">Hub</a><a href="http://127.0.0.1:4949/explainer">Explainer</a><a href="http://127.0.0.1:4949/" class="">Review a text</a><a href="../policy-browser.html" class="">Policy browser</a><a href="#" class="here">Comparison report</a><a href="http://127.0.0.1:4747" class="" target=_blank>Salt viewer</a></nav><header><h1>De-identification: five setups on six drafts <small>${esc(r.model)} · ${r.runs} run(s) · k=${r.k} · ${esc(r.when)}</small></h1>
<table class="sum"><tr><th>setup</th><th>right</th><th>false</th><th>missed</th><th>quality</th><th>tokens in</th></tr>
${ARMS.filter(a => totals[a]).map(a => `<tr><td>${LABEL[a]}</td><td>${totals[a].right}/${totals[a].expected}</td><td>${totals[a].falsePos}</td><td>${totals[a].missed}</td><td><b>${q(totals[a])}</b></td><td>${(r.used?.[a]?.in ?? 0).toLocaleString()}</td></tr>`).join("")}</table></header>
<p class="key"><mark class="gold-v">gold violation</mark> <mark class="gold-ok">gold: not a violation</mark> — hover a mark for the clause. Per setup:<i style="background:#3a9b5c"></i>right <i style="background:#d8433b"></i>false positive <i style="background:#e09a1e"></i>wrong clause <i style="background:#8e44ad"></i>unsupported <i style="background:#b8c0ca"></i>duplicate <i style="background:#fff;border:2px solid #d8433b;width:5px;height:5px"></i>missed</p>
<section id="rules"><h2>The physics: ${RULES.length} implications <small style="color:#6b7482;font-weight:400;margin-left:10px">${RULES.filter(x => x.fired).length} fired in this run · click a rule; drag the graph · green = fired</small></h2>
<div class="wrap"><div id="rlist">${RULES.slice().sort((a, b) => b.fired - a.fired || a.name.localeCompare(b.name)).map(x => `<div data-rule="${esc(x.name)}" class="${x.fired ? "" : "quiet"}">${esc(x.name)}<span>${x.fired ? x.fired + "×" : "—"}</span></div>`).join("")}</div>
<div id="rgraph"><svg></svg></div><div id="rdetail">Pick a rule.</div></div></section>
<script>
const RULES = ${JSON.stringify(RULES)}, GRAPH = ${JSON.stringify(GRAPH)}, CLAUSES = ${JSON.stringify(CLAUSES)};
const byName = new Map(RULES.map(r => [r.name, r])); let notation = "salt";
function detail(name) { const r = byName.get(name); if (!r) return;
  document.querySelectorAll("#rlist div").forEach(d => d.classList.toggle("on", d.dataset.rule === name));
  const cases = Object.entries(r.cases).map(([d, n]) => d + " ×" + n).join(", ");
  const salt = r.of.join(String.fromCharCode(10)) + String.fromCharCode(10) + "  =>" + String.fromCharCode(10) + r.gen.join(String.fromCharCode(10));
  const E = (t) => String(t ?? "").replace(/</g, "&lt;");
  const w = r.words, reg = w ? "<details class=reg open><summary>The regulation's words — " + E(w.cfr) + "</summary>" + (w.parent ? "<div class=par>" + E(w.parent) + "</div>" : "") + (w.paragraph ? "<div class=par><b>" + E(w.paragraph) + "</b></div>" : "<div class=par style=color:#8a93a0>(paragraph not in the corpus)</div>") + w.guidance.map(g => "<details class=reg><summary>HHS guidance " + E(g.id.slice(1)) + ": " + E(g.title) + "</summary><div class=par>" + E(g.text) + "</div></details>").join("") + "</details>" : "";
  document.getElementById("rdetail").innerHTML = "<h3>" + r.name + "</h3>" + (r.plain ? "<p class=plain>" + E(r.plain) + "</p>" : "") + (r.cfr ? "<div>mints a violation of <b>" + r.clause + "</b> — <a href='../policy-browser.html#" + encodeURIComponent(r.cfr) + "' target='policy'>" + r.cfr + "</a><br><span style=color:#6b7482>" + E(CLAUSES[r.clause]?.text ?? "") + "</span></div>" : "") + reg
    + "<div style=margin-top:6px>fired <b>" + r.fired + "</b> time(s)" + (cases ? ": " + cases : "") + "</div>"
    + "<div class=seg><button data-n=salt class=" + (notation === "salt" ? "on" : "") + ">salt</button> <button data-n=cypher class=" + (notation === "cypher" ? "on" : "") + ">Cypher</button></div><pre>" + (notation === "salt" ? salt : r.cypher).replace(/</g, "&lt;") + "</pre>";
  document.querySelectorAll("#rdetail .seg button").forEach(b => b.onclick = () => { notation = b.dataset.n; detail(name); });
  node.attr("stroke-width", d => d.id === name ? 3 : 1.5).attr("stroke", d => d.id === name ? "#1e242c" : "#fff");
  link.attr("stroke-opacity", l => l.source.id === name || l.target.id === name ? 1 : .15).attr("stroke-width", l => l.source.id === name || l.target.id === name ? 2 : 1);
  document.getElementById("rules").scrollIntoView({ block: "nearest" }); }
document.querySelectorAll("#rlist div").forEach(d => d.onclick = () => detail(d.dataset.rule));
document.addEventListener("click", e => { const a = e.target.closest("a[data-rule]"); if (a) { e.preventDefault(); detail(a.dataset.rule); } });
const box = document.getElementById("rgraph"), W = box.clientWidth || 700, H = box.clientHeight || 560;
const svg = d3.select("#rgraph svg").attr("viewBox", [0, 0, W, H]), g = svg.append("g"); svg.call(d3.zoom().scaleExtent([.3, 3]).on("zoom", e => g.attr("transform", e.transform)));
const COLOR = { rule: d => d.fired ? "#3a9b5c" : "#c3cbd4", type: () => "#e09a1e", clause: () => "#d85a8a" }, RAD = { rule: 6, type: 5, clause: 6 };
const byId = new Map(GRAPH.nodes.map(n => [n.id, n])), links = GRAPH.links.map(l => ({ ...l, source: byId.get(l.source), target: byId.get(l.target) }));
const sim = d3.forceSimulation(GRAPH.nodes).force("link", d3.forceLink(links).distance(l => l.kind === "mints" ? 55 : 45).strength(.6)).force("charge", d3.forceManyBody().strength(-160)).force("center", d3.forceCenter(W / 2, H / 2)).force("collide", d3.forceCollide(14));
const link = g.append("g").selectAll("line").data(links).join("line").attr("stroke", l => l.kind === "mints" ? "#d85a8a" : l.kind === "threshold" ? "#8a93a0" : "#e09a1e").attr("stroke-opacity", .5).attr("stroke-dasharray", l => l.kind === "threshold" ? "3 3" : null);
const node = g.append("g").selectAll("circle").data(GRAPH.nodes).join("circle").attr("r", d => RAD[d.kind]).attr("fill", d => COLOR[d.kind](d)).attr("stroke", "#fff").attr("stroke-width", 1.5).style("cursor", d => d.kind === "rule" ? "pointer" : "default")
  .on("click", (e, d) => { if (d.kind === "rule") detail(d.id); })
  .call(d3.drag().on("start", (e, d) => { if (!e.active) sim.alphaTarget(.3).restart(); d.fx = d.x; d.fy = d.y; }).on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; }).on("end", (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = d.fy = null; }));
const label = g.append("g").selectAll("text").data(GRAPH.nodes).join("text").text(d => d.id.replace(/^Clause_/, "")).attr("dx", 8).attr("dy", 3).style("font-weight", d => d.kind === "rule" ? 600 : 400).style("fill", d => d.kind === "rule" && !d.fired ? "#9aa3ae" : "#1e242c");
sim.on("tick", () => { link.attr("x1", l => l.source.x).attr("y1", l => l.source.y).attr("x2", l => l.target.x).attr("y2", l => l.target.y); node.attr("cx", d => d.x).attr("cy", d => d.y); label.attr("x", d => d.x).attr("y", d => d.y); });
</script>`;
for (const d of D) {
  const exp = d.gold.observations.filter(o => o.violation).length;
  html += `<section class="case"><h2>${esc(d.title)} <small>${d.id} · by ${esc(d.author)} · ${exp} violations expected</small></h2><div class="text">${marked(d)}</div>`;
  if (d.gold.traps?.length) html += `<div class="traps"><b>Traps:</b> ${d.gold.traps.map(esc).join(" · ")}</div>`;
  html += `<div class="grid">`;
  for (const a of ARMS) { const rs = r.results.filter(x => x.arm === a && x.draft === d.id); if (!rs.length) continue;
    const tot = rs.reduce((t, x) => { const s = score(d, x.violations); t.r += s.right; t.e += s.expected; t.f += s.falsePos + s.unsupported; return t; }, { r: 0, e: 0, f: 0 });
    html += `<div class="arm"><h3>${LABEL[a]}<span>${tot.r}/${tot.e} · ${tot.f} false</span></h3>`;
    for (const x of rs) { const { verdict, missed } = judge(d, x.violations);
      html += `<div class="run">${rs.length > 1 ? `<div class="rl">run ${x.run}</div>` : ""}`;
      x.violations.forEach((v, j) => { const k = verdict[j]; html += `<div class="v ${k.cls}" title="${esc(v.reason || "")}"><i></i><span class="sp">${esc(v.span)}</span><span class="cl">${esc(clausePath(v.clause).replace("164.514(b)(2)(i)", "…(i)"))}</span><span class="why">${esc(k.note || v.reason || "")}</span></div>`; });
      for (const m of missed) html += `<div class="v missed"><i></i><span class="sp">${esc(m.value)}</span><span class="cl">missed</span><span class="why">${esc(m.type)}${/Cypher profile only/.test(m.why ?? "") ? " (needs arithmetic)" : ""}</span></div>`;
      if (!x.violations.length && !missed.length) html += `<div class="v right"><i></i><span class="why">nothing reported, nothing expected</span></div>`;
      if (x.observations) { const fired = firedIn[`${x.arm}|${x.draft}|${x.run}`] ?? [], counts = {}; for (const v of fired) if (v.rule) counts[v.rule] = (counts[v.rule] || 0) + 1;
        html += `<div class="applied"><b>rules applied:</b> ${Object.keys(counts).length ? Object.entries(counts).map(([n, c]) => `<a href="#rules" data-rule="${esc(n)}">${esc(n)}${c > 1 ? " ×" + c : ""}</a>`).join("") : "<span style=color:#8a93a0>none — nothing completed a pattern</span>"}</div>`; }
      if (x.observations) html += `<details class="obs"><summary>${x.observations.length} observations by the reader</summary>${x.observations.map(o => `<div>${esc(o.type)} · ${esc(o.span)}${o.resolved ? " → " + esc(o.resolved) : ""}${o.number != null ? " = " + o.number : ""}</div>`).join("")}</details>`;
      html += `</div>`; }
    html += `</div>`; }
  html += `</div></section>`;
}
html += `</body></html>`;
const out = arg("out", file.replace(/\.json$/, ".html")); writeFileSync(out, html); console.log(`written ${out}`);
try { writeFileSync(new URL("../demo/deid/runs/latest.html", import.meta.url), html); } catch { /* fine */ }
