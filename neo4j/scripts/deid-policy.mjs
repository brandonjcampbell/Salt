// A browser for the policy: the regulation and guidance on the left, the graph of it on the right.
//   node scripts/deid-policy.mjs [--out demo/deid/policy-browser.html]
// Self-contained (D3 inlined). Reads the corpus (data/hipaa-corpus or HIPAA_CORPUS) and the physics.
import { readFileSync, writeFileSync } from "node:fs";
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf("--" + k); return i < 0 ? d : argv[i + 1]; };
if (arg("corpus")) process.env.HIPAA_CORPUS = arg("corpus");
const { loadCorpus } = await import("../demo/deid/arms.mjs");
import { CLAUSES, bundle, AUTHOR as POLICY_AUTHOR } from "../demo/deid/deid.physics.mjs";
import { loadBundle } from "../engine/bundle.mjs";
import { bundle as privacyBundle } from "../demo/privacy/privacy.physics.mjs";
const C = loadCorpus(), B = bundle({ cypher: true }), bodies = new Map(B.patterns.map(p => [p.name, p.body]));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// which rules attach to which CFR paragraph, through the clause they mint
const rulesByCfr = {};
// a rule is shown at the paragraph its violation names, and at every paragraph it says it embodies (`cites`)
for (const i of B.implications) { const clause = bodies.get(i.generates).find(c => c[1] === "VIOLATES")?.[2]; const cfr = clause && CLAUSES[clause]?.cfr; for (const at of new Set([cfr, ...(i.cites || [])].filter(Boolean))) (rulesByCfr[at] ??= []).push({ name: i.name, clause, plain: i.plain || "", cited: at !== cfr }); }
// the Privacy Rule (Subpart E) as salt: its rules at every paragraph they cite, its definitions at theirs
const PB = privacyBundle(), pbodies = new Map(PB.patterns.map(p => [p.name, p.body]));
for (const i of PB.implications) for (const at of new Set(i.cites)) (rulesByCfr[at] ??= []).push({ name: i.name, plain: i.plain, cited: true, bundle: "privacy" });
const defsByCfr = {}; for (const d of PB.definitions) (defsByCfr[d.cfr] ??= []).push(d.concept);
// every rule, both bundles, as the page shows it when one is picked
const line = (c) => c.map(t => Array.isArray(t) ? "(" + t.join(" ") + ")" : String(t)).join(" ");
const rules = {};
for (const i of B.implications) rules[i.name] = { bundle: "deid", plain: i.plain || "", cites: i.cites || [], of: bodies.get(i.of).map(line), gen: bodies.get(i.generates).map(line) };
for (const i of PB.implications) rules[i.name] = { bundle: "privacy", plain: i.plain, cites: i.cites, of: pbodies.get(i.of).map(line), gen: pbodies.get(i.generates).map(line) };
// guidance referenced by clauses
const guidanceByCfr = {}; for (const [n, c] of Object.entries(CLAUSES)) for (const g of c.guidance || []) (guidanceByCfr[c.cfr] ??= new Set()).add(g);

// the corpus as the page needs it
const parts = {}; for (const s of C.sections) ((parts[s.part] ??= {})[s.subpart_title || s.subpart] ??= []).push({ id: s.id, title: s.title });
const sections = C.sections.map(s => ({ id: s.id, title: s.title, subpart: s.subpart_title, paragraphs: C.paragraphs.filter(p => p.section === s.id).map(p => ({ id: p.id, path: p.path, depth: (p.path.match(/\(/g) || []).length, text: p.text })) }));
const guidance = C.guidance.map(g => ({ id: g.id, title: g.title, text: g.text }));
const refs = Array.from(C.refsOf, ([from, tos]) => tos.map(to => ({ source: from, target: to }))).flat();
const cites = Array.from(C.citedBy, ([target, gs]) => gs.map(g => ({ source: g, target: target.replace(/\(.*$/, ""), para: target }))).flat();
// Each rule as the record names it: a firing in Aura carries its rule as the implication's statement id
// (Rel_<hash>, by the policy author), so the browser can ask Aura for a rule's firings by that id. Worked out
// here the way the runner does it: the bundle loaded under the policy author, each implies statement found by
// the label of the pattern it is of.
const ruleIds = {}; { const { g } = loadBundle(bundle(), POLICY_AUTHOR);
  for (const c of g.contexts) { if (!/^implies#/.test(c.name) || c.author !== POLICY_AUTHOR) continue; const l = g.patterns.get(c.subject)?.label; if (l && /_of$/.test(l)) ruleIds[l.replace(/_of$/, "")] = g.relationshipOf(c).split("#")[0]; } }
const ruleClause = Object.fromEntries(B.implications.map(i => [i.name, bodies.get(i.generates).find(c => c[1] === "VIOLATES")?.[2] || null]));
const DATA = { ruleIds, ruleClause, parts, sections, guidance, refs, cites, rulesByCfr, rules, defsByCfr, guidanceByCfr: Object.fromEntries(Object.entries(guidanceByCfr).map(([k, v]) => [k, [...v]])), clauses: CLAUSES };
const d3src = readFileSync(new URL("../demo/deid/vendor/d3.v7.min.js", import.meta.url), "utf8").replace(/<\/script/g, "<\\/script");
const dagresrc = readFileSync(new URL("../demo/deid/vendor/dagre.min.js", import.meta.url), "utf8").replace(/<\/script/g, "<\\/script");   // @dagrejs/dagre 3.1.4, MIT (vendor/dagre.LICENSE)

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>HIPAA de-identification — the policy and its graph</title><style>
a.aura{color:#0a7a8f;text-decoration:none;font-weight:600;border:none;background:none;padding:0}a.aura:hover{text-decoration:underline}
html,body{margin:0;height:100%;background:#f6f7f9;color:#1e242c;font:14px/1.55 -apple-system,Segoe UI,Roboto,sans-serif}
#app{display:grid;grid-template-columns:260px 1fr 46%;height:calc(100vh - 31px)}#topnav{display:flex;gap:4px;align-items:center;padding:6px 14px;background:#1e242c;color:#c3cbd4;font-size:12px}#topnav a{color:#e8ecf0;text-decoration:none;padding:3px 9px;border-radius:5px}#topnav a:hover{background:#2e3640}#topnav a.here{background:#3a9b5c;color:#fff}#topnav .brand{font-weight:600;color:#fff;margin-right:8px}#topnav .sep{color:#4c5663;margin:0 4px}
#nav{overflow:auto;background:#fff;border-right:1px solid #e3e6ea;font-size:12.5px}#nav h4{margin:12px 12px 4px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#8a93a0}#nav h5{margin:8px 12px 2px;font-size:11.5px;color:#4c5663;font-weight:600}
#nav h5.tg{cursor:pointer;user-select:none}#nav h5.tg:hover{color:#1e242c}#nav h5.tg .ar{display:inline-block;width:10px;color:#8a93a0}#nav h5.tg .ct{color:#aab1bb;font-weight:400;font-size:10.5px}#nav a{display:block;padding:3px 12px 3px 20px;color:#1e242c;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#nav a:hover{background:#f1f3f5}#nav a.on{background:#e8f0fb}#nav a.has{border-left:3px solid #3a9b5c;padding-left:17px}
#nav input{width:calc(100% - 24px);margin:10px 12px 0;padding:5px 8px;border:1px solid #cfd5dc;border-radius:5px;font:inherit;font-size:12.5px}
#doc{overflow:auto;padding:22px 32px;background:#fff;border-right:1px solid #e3e6ea}#doc h2{font-size:17px;margin:0 0 2px}#doc .sub{color:#6b7482;font-size:12.5px;margin-bottom:14px}
.p{margin:4px 0;padding:4px 8px;border-radius:5px;position:relative}.p:hover{background:#f6f7f9}.p.on{background:#e8f0fb}.p .id{color:#8a93a0;font-size:11px;font-family:ui-monospace,Menlo,Consolas,monospace;margin-right:6px}
.p.clause{background:#fffbea;border-left:3px solid #e09a1e}.p.clause.on{background:#fff3cc}
.rules{margin:4px 0 0 20px;font-size:12px}.rules a{display:inline-block;margin:2px 4px 2px 0;padding:1px 7px;border-radius:10px;background:#e8f5ec;color:#246b3c;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;text-decoration:none;cursor:pointer}.rules .plain{color:#6b7482;margin:2px 0 4px}
.rules a.privacy{background:#e6f2f5;color:#1d5f73}.rules .def{display:inline-block;margin:2px 4px 2px 0;padding:1px 7px;border-radius:10px;background:#f3eafc;color:#5b3a8c;font-size:11px}
.sechead{margin:-6px 0 12px;font-size:12px}.cov{border-collapse:collapse;font-size:12.5px;margin:8px 0 18px}.cov td:first-child{white-space:nowrap}.cov td,.cov th{padding:3px 10px;border-bottom:1px solid #eef0f3;text-align:left}.cov th{color:#6b7482;font-weight:600}.cov .bar{display:inline-block;height:8px;border-radius:4px;background:#3a9b5c;vertical-align:middle}.cov .bar0{background:#e3e6ea}
#info .pat{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;color:#1e242c;white-space:pre-wrap;margin:4px 0}#info .pat b{color:#8a93a0;font-weight:600}
.gref{font-size:12px;color:#345;margin:2px 0 0 20px}.gref a{color:#2b5fa8;text-decoration:none;margin-right:8px}
#side{display:grid;grid-template-rows:auto 1fr auto;min-width:0}#mode{padding:8px 12px;background:#fff;border-bottom:1px solid #e3e6ea;font-size:12.5px;display:flex;gap:8px;align-items:center}#mode button{font:inherit;font-size:12px;padding:3px 10px;border:1px solid #cfd5dc;background:#fff;border-radius:5px;cursor:pointer}#mode button.on{background:#1e242c;color:#fff;border-color:#1e242c}#mode .k{margin-left:auto;color:#6b7482;font-size:11.5px}#mode .k i{display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 3px 0 8px}
#graph{position:relative;min-height:0}#graph svg{width:100%;height:100%}#graph text{font-size:10px;pointer-events:none}
#info{padding:8px 12px;background:#fff;border-top:1px solid #e3e6ea;font-size:12px;color:#4c5663;min-height:44px;max-height:240px;overflow:auto}
</style><script>${d3src}</script><script>${dagresrc}</script></head><body><nav id="topnav"><a class="brand" href="http://127.0.0.1:4949/hub" style="color:#fff">De-identification · Salt on Neo4j</a><a href="http://127.0.0.1:4949/hub">Hub</a><a href="http://127.0.0.1:4949/explainer">Explainer</a><a href="http://127.0.0.1:4949/" class="">Review a text</a><a href="#" class="here">Policy browser</a><a href="./runs/latest.html" class="">Comparison report</a><a href="http://127.0.0.1:4747" class="" target=_blank>Salt viewer</a></nav><div id="app">
<div id="nav"><input id="find" placeholder="find a section or word…"></div>
<div id="doc"></div>
<div id="side"><div id="mode"><button data-m="corpus" class="on">Whole policy</button><button data-m="section">This section</button><span class="sep" style="color:#cfd5dc">|</span><button data-l="force" class="on" title="a force-directed layout">force</button><button data-l="dagre" title="a layered layout (dagre): the regulation top to bottom, rules under the paragraphs they embody">dagre</button><span class="k"><i style="background:#8ab4f8"></i>section <i style="background:#b48cff"></i>guidance <i style="background:#e09a1e"></i>paragraph that is a clause <i style="background:#3a9b5c"></i>salt rule <i style="background:#c3cbd4"></i>paragraph</span></div><div id="graph"><svg></svg></div><div id="info">Pick a section on the left. In “Whole policy” the graph is every section and guidance note and the references between them; in “This section” it is the section's paragraphs as a tree, with the salt rules that attach to them.</div></div>
</div><script>
const D = ${JSON.stringify(DATA)};
const S = { mode: "corpus", section: null, para: null, layout: "force" };
const secById = new Map(D.sections.map(s => [s.id, s])), guidById = new Map(D.guidance.map(g => [g.id, g]));
const hasRules = new Set(Object.keys(D.rulesByCfr).map(c => c.replace(/\\(.*$/, "")));
const esc = (s) => String(s ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
// ---- nav
// the nav: every part and subpart of the regulation, folded; Subpart E (the Privacy Rule) open, and whatever holds
// the section being read, or matches what is typed in the find box
const OPEN = new Set(Object.entries(D.parts).flatMap(([part, subs]) => Object.entries(subs).filter(([, secs]) => secs.some(s => s.id === "164.500")).map(([sub]) => part + "|" + sub)));
function nav(filter = "") {
  const f = filter.toLowerCase(); let h = "";
  const fold = (key, label, n, open) => '<h5 class="tg" data-key="' + esc(key) + '"><span class="ar">' + (open ? "▾" : "▸") + "</span> " + esc(label) + ' <span class="ct">' + n + "</span></h5>";
  for (const [part, subs] of Object.entries(D.parts)) { h += "<h4>45 CFR Part " + part + "</h4>";
    for (const [sub, secs] of Object.entries(subs)) { const rows = secs.filter(s => !f || (s.id + " " + s.title).toLowerCase().includes(f) || secById.get(s.id).paragraphs.some(p => p.text.toLowerCase().includes(f)));
      if (!rows.length) continue; const key = part + "|" + sub, open = !!f || OPEN.has(key) || rows.some(s => s.id === S.section);
      h += fold(key, sub, rows.length, open) + (open ? rows.map(s => '<a href="#" data-sec="' + s.id + '" class="' + (hasRules.has(s.id) ? "has" : "") + (S.section === s.id ? " on" : "") + '">§ ' + s.id + " " + esc(s.title.replace(/^§\\s*[\\d.]+\\s*/, "")) + "</a>").join("") : ""); } }
  h = '<h4>The Privacy Rule as salt</h4><a href="#" data-sec="COVERAGE" class="' + (S.section === "COVERAGE" ? "on" : "") + '">Coverage of Subpart E</a>' + h;
  const gs = D.guidance.filter(g => !f || (g.id + " " + g.title + " " + g.text).toLowerCase().includes(f)), gopen = !!f || OPEN.has("G") || gs.some(g => g.id === S.section);
  if (gs.length) h += "<h4>HHS guidance (2012)</h4>" + fold("G", "De-identification guidance", gs.length, gopen) + (gopen ? gs.map(g => '<a href="#" data-sec="' + g.id + '" class="' + (S.section === g.id ? "on" : "") + '">' + g.id.slice(1) + " " + esc(g.title) + "</a>").join("") : "");
  const typing = document.activeElement && document.activeElement.id === "find";
  document.getElementById("nav").innerHTML = '<input id="find" placeholder="find a section or word…" value="' + esc(filter) + '">' + h;
  const find = document.getElementById("find"); find.oninput = (e) => nav(e.target.value);
  if (typing) { find.focus(); find.setSelectionRange(find.value.length, find.value.length); }   // keep typing where it was
  document.querySelectorAll("#nav a").forEach(a => a.onclick = (e) => { e.preventDefault(); open(a.dataset.sec); });
  document.querySelectorAll("#nav h5.tg").forEach(t => t.onclick = () => { const k = t.dataset.key; OPEN.has(k) ? OPEN.delete(k) : OPEN.add(k); nav(find.value); });
}
// ---- doc
function open(id, para = null) { S.section = id; S.para = para; const doc = document.getElementById("doc");
  if (id === "COVERAGE") { doc.innerHTML = coverage(); doc.querySelectorAll("a[data-go]").forEach(a => a.onclick = (e) => { e.preventDefault(); const t = a.dataset.go, sec = t.replace(/\\(.*$/, "").replace(/\\[.*$/, ""); S.mode = "section"; mode(); open(sec, t !== sec ? t : null); }); nav(document.getElementById("find")?.value || ""); draw(); doc.scrollTop = 0; return; }
  if (id.startsWith("G")) { const g = guidById.get(id); doc.innerHTML = "<h2>HHS guidance " + g.id.slice(1) + ". " + esc(g.title) + "</h2><div class=sub>Guidance Regarding Methods for De-identification of PHI, November 26, 2012</div>" + g.text.split(/\\n\\s*\\n/).map(t => "<div class=p>" + esc(t) + "</div>").join(""); }
  else { const s = secById.get(id); const own = D.rulesByCfr[s.id] || [];
    doc.innerHTML = "<h2>§ " + s.id + " " + esc(s.title.replace(/^§\\s*[\\d.]+\\s*/, "")) + "</h2><div class=sub>" + esc(s.subpart) + "</div>" + (own.length ? '<div class="rules sechead">The section as a whole: ' + own.map(r => '<a class="' + (r.bundle || "") + '" data-rule="' + r.name + '">' + r.name + "</a>").join("") + "</div>" : "") + s.paragraphs.map(p => { const rules = D.rulesByCfr[p.id] || [], gs = D.guidanceByCfr[p.id] || [], defs = D.defsByCfr[p.id] || [];
      // a paragraph that only frames the ones beneath it ((a), (b)) has no rule of its own: say which rules make it up. (a) is met by (b).
      const under = rules.length ? [] : [...new Set(Object.entries(D.rulesByCfr).filter(([k]) => k !== p.id && k.startsWith(p.id === "164.514(a)" ? "164.514(b)" : p.id + "(")).flatMap(([, rs]) => rs.map(r => r.name)))];
      return '<div class="p' + (rules.length ? " clause" : "") + (S.para === p.id ? " on" : "") + '" data-para="' + p.id + '" style="margin-left:' + (Math.max(0, p.depth - 1) * 18) + 'px"><a class=id href="#' + encodeURIComponent(p.id) + '" title="link to this paragraph" style="text-decoration:none;color:#8a93a0">' + esc(p.path || "") + "</a>" + esc(p.text.replace(/^(\\([a-zA-Z0-9]+\\)\\s*)+/, ""))
        + (defs.length ? '<div class=rules>' + defs.map(c => '<span class=def title="this paragraph defines the concept the salt uses">defines ' + esc(c) + "</span>").join("") + "</div>" : "")
        + (rules.length ? '<div class=rules>' + rules.map(r => '<a class="' + (r.bundle || "") + '" data-rule="' + r.name + '">' + r.name + "</a>").join("") + (rules.length <= 4 ? rules.filter(r => r.plain).map(r => "<div class=plain>" + esc(r.plain) + "</div>").join("") : "<div class=plain>" + rules.length + " rules embody this paragraph; pick one to see it.</div>") + (rules.some(r => r.bundle !== "privacy") ? "<div class=plain>" + auraLink([...new Set(rules.filter(r => r.bundle !== "privacy").map(r => r.name))], p.id, "open this paragraph's rules and all their firings") + "</div>" : "") + "</div>" : "")
        + (under.length ? '<div class=rules style="opacity:.75"><div class=plain>No rule of its own. ' + (["164.514(a)", "164.514(b)"].includes(p.id) ? 'It is met one of two ways: an expert has determined it (Expert_Determined, under (b)(1)), or none of the Safe Harbor rules under (b)(2) fires.' : 'It is met when none of the rules beneath it fires.') + ' A rule that said so itself would need to know that nothing fired, which a pattern cannot see until everything has settled.</div>' + under.map(n => '<a data-rule="' + n + '">' + n + "</a>").join("") + "</div>" : "")
        + (gs.length ? "<div class=gref>guidance: " + gs.map(g => '<a href="#" data-sec="' + g + '">' + g.slice(1) + " " + esc(guidById.get(g)?.title ?? "") + "</a>").join("") + "</div>" : "") + "</div>"; }).join(""); }
  document.querySelectorAll("#doc .p[data-para]").forEach(el => el.onclick = (e) => { if (e.target.closest("a")) return; S.para = el.dataset.para; document.querySelectorAll("#doc .p").forEach(x => x.classList.toggle("on", x.dataset.para === S.para)); focus(S.para); });
  document.querySelectorAll("#doc a[data-sec]").forEach(a => a.onclick = (e) => { e.preventDefault(); open(a.dataset.sec); });
  // a rule: open it in the Salt viewer (one tab, reused), and show it here beside the graph
  document.querySelectorAll("#doc a[data-rule]").forEach(a => { a.href = viewerUrl(a.dataset.rule); a.target = "saltviewer"; a.title = "open in the Salt viewer"; a.onclick = () => { S.mode = "section"; mode(); focus(a.dataset.rule); showRule(a.dataset.rule); }; });
  bindAura(doc);
  nav(document.getElementById("find")?.value || ""); draw(); if (para) { const el = document.querySelector('#doc .p[data-para="' + para + '"]'); el && el.scrollIntoView({ block: "center" }); } else doc.scrollTop = 0; }
// ---- a rule, in full: what it says, what it cites, its pattern and what it concludes
// the Salt viewer (npm run explore, port 4747), opened at the implication, in the bundle it belongs to
const VIEWER = "http://localhost:4747", DEID_BUNDLE = "deid + deid-census + deid-roster + deid-registry";
// ---- Aura: the hub that serves this page knows where Aura is (/api/live: host and database only). A rule of the
// de-identification salt opens in Neo4j Browser with its implication, every firing of it, what each firing rested on
// and what it made. (The Privacy Rule salt is not published to Aura, so its rules have no such link.)
let AURA = null; if (/^https?:$/.test(location.protocol)) fetch("/api/live").then(r => r.json()).then(j => { AURA = j.aura || null; bindAura(document); }).catch(() => {});
function auraCypher(names, label) { const NL = String.fromCharCode(10), q = (x) => "'" + String(x).replace(/'/g, "") + "'";
  const ids = names.map(n => D.ruleIds[n]).filter(Boolean), para = /^164\./.test(label);
  const clauses = para ? [...new Set(names.map(n => D.ruleClause[n]).filter(Boolean))] : [];
  return "// " + label + ": every firing of " + names.join(", ") + " in the record, what each rested on and what it made." + NL
    + "// A firing names its rule by the implication's statement id" + (clauses.length ? "; a violation it made names the clause it violates" : "") + "." + NL
    + "MATCH (f:Firing {world: 'deid'})" + NL
    + "WHERE f.rule IN [" + ids.map(q).join(", ") + "]"
    + (clauses.length ? NL + "   OR EXISTS { MATCH (v:Relationship {pred: 'VIOLATES'})-[:SALT_BY]->(f) MATCH (v)-[:SALT_TO]->(c:Concept) WHERE c.name IN [" + clauses.map(q).join(", ") + "] }" : "") + NL
    + "OPTIONAL MATCH (f)-[sp:SALT_PREMISE]->(p:Relationship)-[pe:SALT_OF|SALT_TO]->(pc)" + NL
    + "OPTIONAL MATCH (m:Relationship)-[mb:SALT_BY]->(f)" + NL
    + "OPTIONAL MATCH (m)-[me:SALT_OF|SALT_TO]->(mc)" + NL
    + "RETURN f, sp, p, pe, pc, mb, m, me, mc LIMIT 2000"; }
function auraUrl(names, label) { return "https://browser.neo4j.io/?connectURL=" + encodeURIComponent("neo4j+s://" + AURA.host) + (AURA.db ? "&db=" + encodeURIComponent(AURA.db) : "") + "&cmd=edit&arg=" + encodeURIComponent(auraCypher(names, label)); }
function auraMissing() { document.getElementById("info").insertAdjacentHTML("afterbegin", "<div style='color:#a35b00;margin-bottom:6px'>Aura is not known here: open this page from the hub (start.ps1, then http://localhost:4949/policy) with Aura in .env.</div>"); }
const auraLink = (names, label, text) => '<a href="#" class=aura data-aura="' + esc(names.join(",")) + '" data-label="' + esc(label) + '">' + esc(text) + " in Aura ↗</a>";
// With Aura known the link is a real one (hover shows where it goes; it opens in one tab, reused); without it, a click says why.
function bindAura(root) { root.querySelectorAll("a[data-aura]").forEach(a => { const names = a.dataset.aura.split(","), label = a.dataset.label;
  if (AURA) { a.href = auraUrl(names, label); a.target = "saltaura"; a.rel = "noopener"; a.title = "Neo4j Browser on Aura, with the query in the editor"; a.onclick = (e) => e.stopPropagation(); }
  else { a.href = "#"; a.onclick = (e) => { e.preventDefault(); e.stopPropagation(); auraMissing(); }; } }); }
function viewerUrl(name) { const r = D.rules[name]; return VIEWER + "/?open=" + encodeURIComponent(r && r.bundle === "privacy" ? "privacy" : DEID_BUNDLE) + "#physics/patterns/" + encodeURIComponent("implication:" + name); }
function showRule(name) { const r = D.rules[name]; if (!r) return; const info = document.getElementById("info");
  info.innerHTML = "<b>" + esc(name) + "</b> <span style='color:#8a93a0'>" + (r.bundle === "privacy" ? "Privacy Rule salt (hhs)" : "de-identification salt") + "</span><div>" + esc(r.plain) + "</div>"
    + "<div class=pat><b>if</b>\\n  " + r.of.map(esc).join("\\n  ") + "\\n<b>then</b>\\n  " + r.gen.map(esc).join("\\n  ") + "</div>"
    + '<div style="margin:4px 0"><a href="' + viewerUrl(name) + '" target="saltviewer" style="color:#2b5fa8;text-decoration:none;font-weight:600">open ' + esc(name) + ' in the Salt viewer ↗</a></div>'
    + (r.bundle === "privacy" ? "" : '<div style="margin:4px 0">' + auraLink([name], name, "open " + name + " and every firing of it") + "</div>")
    + "<div>cites " + r.cites.map(c => '<a href="#' + encodeURIComponent(c) + '" style="color:#2b5fa8;text-decoration:none;margin-right:6px">' + esc(c) + "</a>").join("") + "</div>"; bindAura(info); }
// ---- coverage: every paragraph of Subpart E, and whether some salt says what it does
function coverage() { const secs = D.sections.filter(s => /^164\\.5(0\\d|1\\d|2\\d|3[0-5])$/.test(s.id)); let tot = 0, cov = 0, rows = "", gaps = [];
  const covered = (p) => !!(D.rulesByCfr[p.id] || D.defsByCfr[p.id] || Object.keys(D.rulesByCfr).some(k => k.startsWith((p.id === "164.514(a)" ? "164.514(b)" : p.id) + "("))), na = (p) => /\\[Reserved\\]/i.test(p.text);
  for (const s of secs) { let ps = s.paragraphs.filter(p => p.path && !na(p)); if (!ps.length) ps = [{ id: s.id, text: "" }];   // a section that is one unlabelled paragraph (164.535) counts as one
    const c = ps.filter(covered); tot += ps.length; cov += c.length; gaps.push(...ps.filter(p => !covered(p)).map(p => p.id));
    const n = new Set(ps.flatMap(p => (D.rulesByCfr[p.id] || []).map(r => r.name))).size, pct = ps.length ? Math.round(100 * c.length / ps.length) : 100;
    rows += '<tr><td><a href="#" data-go="' + s.id + '">§ ' + s.id + "</a></td><td>" + esc(s.title.replace(/^§\\s*[\\d.]+\\s*/, "")) + "</td><td>" + c.length + " / " + ps.length + '</td><td><span class="bar" style="width:' + pct * .8 + 'px"></span><span class="bar bar0" style="width:' + (100 - pct) * .8 + 'px"></span> ' + pct + "%</td><td>" + n + "</td></tr>"; }
  const nrules = Object.values(D.rules).filter(r => r.bundle === "privacy").length, ndeid = Object.values(D.rules).filter(r => r.bundle === "deid").length;
  return "<h2>The HIPAA Privacy Rule as salt</h2><div class=sub>45 CFR Part 164, Subpart E (164.500–164.535): " + cov + " of " + tot + " paragraphs are embodied by a rule or define a concept the rules use</div>"
    + "<p style='font-size:13px;color:#4c5663;max-width:720px'>" + nrules + " implications by <b>hhs</b> (the regulation's author) cover the uses and disclosures, authorizations, attestations, the individual's rights and the administrative duties; " + ndeid + " more, from the de-identification demo, cover 164.514(a)–(c). Every rule cites the paragraphs it embodies and settles worked cases through the engine (test/privacy-rule.test.mjs). Pick a section to see its salt paragraph by paragraph.</p>"
    + "<table class=cov><tr><th>Section</th><th></th><th>Paragraphs with salt</th><th></th><th>Rules</th></tr>" + rows + "</table>"
    + (gaps.length ? "<h4 style='font-size:12px;color:#6b7482'>Paragraphs with no salt</h4><div style='font-size:12px'>" + gaps.map(id => '<a href="#" data-go="' + id + '" style="margin-right:8px;color:#2b5fa8">' + esc(id) + "</a>").join("") + "</div>" : "<p>Every paragraph has its salt.</p>"); }
// ---- graph
const svg = d3.select("#graph svg"), g = svg.append("g"); let sim, node, link, label;
const zoomer = d3.zoom().scaleExtent([.05, 4]).on("zoom", e => g.attr("transform", e.transform)); svg.call(zoomer);
function corpusGraph() {
  const nodes = [...D.sections.map(s => ({ id: s.id, kind: "section", label: "§" + s.id, rules: hasRules.has(s.id) })), ...D.guidance.map(x => ({ id: x.id, kind: "guidance", label: x.id.slice(1) }))];
  const ids = new Set(nodes.map(n => n.id)), links = [...D.refs.filter(l => ids.has(l.source) && ids.has(l.target)).map(l => ({ ...l, kind: "ref" })), ...D.cites.filter(l => ids.has(l.source) && ids.has(l.target)).map(l => ({ source: l.source, target: l.target, kind: "cite" }))];
  return { nodes, links }; }
function sectionGraph() { const id = S.section; if (!id || id.startsWith("G")) return { nodes: [], links: [] }; const s = secById.get(id);
  const nodes = [{ id: s.id, kind: "section", label: "§" + s.id }], links = []; const paraIds = new Set(s.paragraphs.map(p => p.id));
  for (const p of s.paragraphs) { const rules = D.rulesByCfr[p.id] || []; nodes.push({ id: p.id, kind: rules.length ? "clause" : "para", label: p.path || p.id, text: p.text }); let parent = p.id; do { parent = /\\)$/.test(parent) ? parent.replace(/\\([a-zA-Z0-9]+\\)$/, "") : s.id; } while (parent !== s.id && !paraIds.has(parent)); links.push({ source: parent, target: p.id, kind: "tree" });
    for (const r of rules) { if (!nodes.some(n => n.id === r.name)) nodes.push({ id: r.name, kind: "rule", label: r.name, plain: r.plain }); links.push({ source: r.name, target: p.id, kind: "mints" }); }
    for (const gid of D.guidanceByCfr[p.id] || []) { if (!nodes.some(n => n.id === gid)) nodes.push({ id: gid, kind: "guidance", label: gid.slice(1) }); links.push({ source: gid, target: p.id, kind: "cite" }); } }
  const ids = new Set(nodes.map(n => n.id)); return { nodes, links: links.filter(l => ids.has(l.source) && ids.has(l.target)) }; }
const COLOR = { section: "#8ab4f8", guidance: "#b48cff", clause: "#e09a1e", rule: "#3a9b5c", para: "#c3cbd4" }, RAD = { section: 7, guidance: 6, clause: 6, rule: 5, para: 3.5 };
function draw() { const data = S.mode === "corpus" ? corpusGraph() : sectionGraph(); g.selectAll("*").remove(); if (sim) sim.stop();
  const W = document.getElementById("graph").clientWidth || 600, H = document.getElementById("graph").clientHeight || 500; svg.attr("viewBox", [0, 0, W, H]);
  const byId = new Map(data.nodes.map(n => [n.id, n])), links = data.links.map(l => ({ ...l, source: byId.get(l.source), target: byId.get(l.target) }));
  const tree = S.mode === "section", dag = S.layout === "dagre";
  const crowded = data.nodes.filter(d => d.kind === "rule").length > 30;   // many rules: name them on hover, not all at once
  const labelled = (d) => (d.kind !== "para" || tree) && !(crowded && d.kind === "rule");
  if (dag) {
    // a layered layout: each node a box as wide as its circle and label; a rule sits under the paragraphs it embodies
    const G = new dagre.graphlib.Graph(); G.setGraph({ rankdir: "LR", nodesep: 4, ranksep: tree ? 36 : 70, marginx: 20, marginy: 20 }); G.setDefaultEdgeLabel(() => ({}));   // the regulation's depth across, its breadth down
    const wOf = (d) => 2 * RAD[d.kind] + (labelled(d) ? String(d.label).length * 6.2 + 4 : 0);
    for (const d of data.nodes) G.setNode(d.id, { width: wOf(d), height: 2 * RAD[d.kind] + 10 });
    for (const l of links) if (l.source && l.target && l.source !== l.target) l.kind === "mints" ? G.setEdge(l.target.id, l.source.id) : G.setEdge(l.source.id, l.target.id);
    dagre.layout(G);
    for (const d of data.nodes) { const p = G.node(d.id); d.x = d.fx = p.x - wOf(d) / 2 + RAD[d.kind]; d.y = d.fy = p.y; }
    sim = d3.forceSimulation(data.nodes).stop();
  } else {
  for (const d of data.nodes) d.fx = d.fy = null;
  sim = d3.forceSimulation(data.nodes).force("link", d3.forceLink(links).distance(l => l.kind === "tree" ? 28 : l.kind === "mints" ? 40 : 60).strength(l => l.kind === "tree" ? .9 : .3)).force("charge", d3.forceManyBody().strength(tree ? -90 : -70)).force("center", d3.forceCenter(W / 2, H / 2)).force("collide", d3.forceCollide(d => RAD[d.kind] + 5));
  if (tree) sim.force("y", d3.forceY(d => 40 + ((d.id.match(/\\(/g) || []).length) * 48).strength(.5));
  }
  link = g.append("g").selectAll("line").data(links).join("line").attr("stroke", l => l.kind === "cite" ? "#b48cff" : l.kind === "mints" ? "#3a9b5c" : l.kind === "ref" ? "#8ab4f8" : "#cfd5dc").attr("stroke-opacity", l => l.kind === "tree" ? .8 : .45).attr("stroke-width", l => l.kind === "mints" ? 1.8 : 1);
  node = g.append("g").selectAll("circle").data(data.nodes).join("circle").attr("r", d => RAD[d.kind]).attr("fill", d => COLOR[d.kind]).attr("stroke", d => d.kind === "section" && d.rules ? "#3a9b5c" : "#fff").attr("stroke-width", d => d.kind === "section" && d.rules ? 2.5 : 1.5).style("cursor", "pointer")
    .on("click", (e, d) => { if (d.kind === "section" || d.kind === "guidance") { if (S.mode === "section" && d.kind === "section") return; open(d.id); } else if (d.kind === "clause" || d.kind === "para") { S.para = d.id; open(S.section, d.id); } else if (d.kind === "rule") { focus(d.id); showRule(d.id); } })
    .on("mouseover", (e, d) => { const t = d.kind === "rule" ? d.plain : d.kind === "section" ? "§ " + d.id + " " + (secById.get(d.id)?.title ?? "") : d.kind === "guidance" ? "Guidance " + d.id.slice(1) + " " + (guidById.get(d.id)?.title ?? "") : d.text; document.getElementById("info").textContent = t || d.id; })
    .call(d3.drag().on("start", (e, d) => { if (!e.active) sim.alphaTarget(.3).restart(); d.fx = d.x; d.fy = d.y; }).on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; }).on("end", (e, d) => { if (!e.active) sim.alphaTarget(0); if (!dag) d.fx = d.fy = null; }));
  label = g.append("g").selectAll("text").data(data.nodes.filter(labelled)).join("text").text(d => d.label).attr("dx", d => RAD[d.kind] + 2).attr("dy", 3).style("fill", d => d.kind === "para" ? "#8a93a0" : "#1e242c").style("font-weight", d => d.kind === "rule" || d.kind === "clause" ? 600 : 400).style("font-size", d => d.kind === "para" ? "9px" : "10px");
  const tick = () => { link.attr("x1", l => l.source.x).attr("y1", l => l.source.y).attr("x2", l => l.target.x).attr("y2", l => l.target.y); node.attr("cx", d => d.x).attr("cy", d => d.y); label.attr("x", d => d.x).attr("y", d => d.y); };
  sim.on("tick", tick);
  if (dag) {   // drawn once, and fitted to the panel
    tick(); const xs = data.nodes.map(d => d.x), ys = data.nodes.map(d => d.y);
    const x0 = Math.min(...xs) - 20, x1 = Math.max(...xs) + 160, y0 = Math.min(...ys) - 20, y1 = Math.max(...ys) + 20;
    // fitted to the panel's width, from the top: a long section scrolls (drag or wheel) rather than shrinking to nothing
    const k = Math.max(.25, Math.min(1.2, W / (x1 - x0))), fitsH = k * (y1 - y0) <= H;
    svg.call(zoomer.transform, d3.zoomIdentity.translate(10 - k * x0, fitsH ? (H - k * (y1 + y0)) / 2 : 10 - k * y0).scale(k));
  } else svg.call(zoomer.transform, d3.zoomIdentity);
  if (S.section) focus(S.para || S.section); }
function focus(id) { if (!node) return; node.attr("stroke", d => d.id === id ? "#1e242c" : d.kind === "section" && d.rules ? "#3a9b5c" : "#fff").attr("stroke-width", d => d.id === id ? 3 : d.kind === "section" && d.rules ? 2.5 : 1.5);
  link.attr("stroke-opacity", l => l.source.id === id || l.target.id === id ? 1 : (S.mode === "corpus" ? .12 : .35)); }
function mode() { document.querySelectorAll("#mode button[data-m]").forEach(b => b.classList.toggle("on", b.dataset.m === S.mode)); document.querySelectorAll("#mode button[data-l]").forEach(b => b.classList.toggle("on", b.dataset.l === S.layout)); draw(); }
document.querySelectorAll("#mode button[data-m]").forEach(b => b.onclick = () => { S.mode = b.dataset.m; mode(); });
document.querySelectorAll("#mode button[data-l]").forEach(b => b.onclick = () => { S.layout = b.dataset.l; mode(); });
function openHash() { const h = decodeURIComponent(location.hash.slice(1)); if (!h) return false;
  if (h.startsWith("G")) { if (guidById.has(h)) { open(h); return true; } return false; }
  if (h === "COVERAGE") { open("COVERAGE"); return true; }
  const sec = h.replace(/\\(.*$/, "").replace(/\\[.*$/, ""); if (!secById.has(sec)) return false; S.mode = "section"; mode(); open(sec, h !== sec && secById.get(sec).paragraphs.some(p => p.id === h) ? h : null); return true; }
window.addEventListener("hashchange", openHash);
nav(); if (!openHash()) { open("164.514"); S.mode = "section"; mode(); }
</script></body></html>`;
const out = arg("out", new URL("../demo/deid/policy-browser.html", import.meta.url)); writeFileSync(out, html); console.log(`written ${out}`);
