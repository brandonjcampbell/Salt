#!/usr/bin/env python3
"""The parse that builds the HIPAA corpus the de-identification comparison runs on.

    python scripts/deid-corpus.py                 rebuild text/, sections/, chunks/, graph/ from raw/
    python scripts/deid-corpus.py --check         rebuild into memory and compare, byte for byte, with what is on disk
    python scripts/deid-corpus.py --corpus DIR    the corpus folder (default: data/hipaa-corpus, or $HIPAA_CORPUS)

Inputs (raw/):  ecfr_45cfr160.xml, ecfr_45cfr164.xml   the regulation, eCFR XML as published
                hhs_deid_guidance.pdf                  HHS, Guidance Regarding Methods for De-identification of PHI, Nov 26 2012
                dhc.json                               2020 Census DHC, P1_001N by ZCTA (the Census API's JSON, one row per ZCTA)
Outputs:        text/hhs_deid_guidance.txt             pdftotext -layout, verbatim
                sections/ecfr_sections.json            102 sections: id, part, subpart, title, text (paragraphs joined by a space)
                sections/ecfr_paragraphs.json          1,696 paragraphs: the <P> children of each section, with their leading label
                sections/ecfr_paragraphs_pathed.json   the same, with the CFR path of each labelled paragraph and an id; a repeated id
                                                       (definitions in 160.103 restart their numbering) is suffixed #2, #3, …
                sections/guidance_sections.json        25 guidance sections G1.1–G3.10: title, text, the CFR paragraphs they cite by §
                sections/safe_harbor_identifiers.json  164.514(b)(2)(i)(A)–(R) and the ZIP sub-items
                chunks/chunks.jsonl                    ~1,200-character windows, 150 overlap, per section — the plain-RAG index
                graph/*.csv                            the GraphRAG graph: Document, Section, Paragraph, Guidance; CONTAINS, HAS_CHILD,
                                                       REFERENCES (section → section, by §), CITES (guidance → paragraph), guidance refs
                graph/zip3_2020.json, raw/zip3_2020.json   the ZCTA counts summed by first three digits — the census the physics asks

The paragraph pathing places every label of a paragraph (the ones it starts with, and those right after its italic
heading) at a CFR level: (a) 1, (1) 2, (i) 3, (A) 4, (1) 5, (i) 6. A label goes where it is the next in a sequence
already on the path ((ii) after (i)) or the first under the level above; that also tells roman (i) from the letter.
(The Dec 2 build used simpler stack rules that put about five hundred paragraphs of Parts 160 and 164 at the wrong
place, among them 164.514(b)(2)(ii) as "164.514(ii)"; this replaces them.) A definition is a paragraph named by its
term, and the items under it are its: 164.501[Marketing](2)(i).
"""
import argparse, csv, io, json, os, re, shutil, subprocess, sys
import xml.etree.ElementTree as ET

ROMAN_ORDER = "i ii iii iv v vi vii viii ix x xi xii xiii xiv xv".split()
ROMAN = set(ROMAN_ORDER)
WINDOW, STRIDE = 1200, 1050

# ---------------------------------------------------------------- the regulation
def text_of(el): return "".join(el.itertext())

LAB = r"(?:\([a-zA-Z0-9]+\)\s*)+"
def labels_of(p):
    """The paragraph's labels: those it starts with, and those right after its italic heading, which belong to the
    same path: "(2) <I>Implementation specifications: ...</I> (i) A covered entity must" is (2)(i)."""
    head = (p.text or "").strip()
    m = re.match(r"^(" + LAB + r")\s*$", head)                # labels, then a child element (the heading)
    flat = re.match(r"^(" + LAB + r")", re.sub(r"\s+", " ", text_of(p)).strip())   # (an italic label is a label too)
    lead = flat.group(1) if flat else ""
    if not lead: return ""
    out = lead
    if m:                                                      # a heading follows the labels: follow the chain of
        for kid in list(p):                                    # heading, labels, heading, labels ... until text begins
            if kid.tag != "I": break
            after = (kid.tail or "").lstrip(" \u2014-")
            m2 = re.match(r"^(" + LAB + r")", after)
            if not m2: break
            out += m2.group(1)
            if after[m2.end():].strip(): break
    return re.sub(r"\s", "", out)

def parse_regulation(raw):
    sections, paragraphs = [], []
    for name in ["ecfr_45cfr160.xml", "ecfr_45cfr164.xml"]:
        root = ET.parse(os.path.join(raw, name)).getroot(); part = root.get("N")
        for sub in root.iter("DIV6"):
            sub_n, sub_title = sub.get("N"), text_of(sub.find("HEAD")).strip()
            for sec in sub.iter("DIV8"):
                sid, title, ps = sec.get("N"), text_of(sec.find("HEAD")).strip(), []
                for p in sec.findall("P"):                      # direct children only: extracts and tables are not paragraphs
                    t = re.sub(r"\s+", " ", text_of(p)).strip()
                    if not t: continue
                    ps.append({"section": sid, "label": labels_of(p), "text": t})
                paragraphs += ps
                sections.append({"id": sid, "part": part, "subpart": sub_n, "subpart_title": sub_title, "title": title,
                                 "text": " ".join(p["text"] for p in ps), "n_paras": len(ps)})
    return sections, paragraphs

# Levels of a CFR path: (a) 1, (1) 2, (i) 3, (A) 4, (1) 5, (i) 6. A label is placed at a level its kind may stand at,
# where it is either the next after the label already there ((ii) after (i), (c) after (b)) or the first under the
# level above ((i) under a (2)). That also tells (i) the roman from (i) the letter after (h), and (v), (x) likewise.
ROMAN_ALL = "i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii xxiv xxv".split()
def readings(s):
    """(level, ordinal) for each way the label can be read, best first."""
    out = []
    if s.isdigit(): out += [(2, int(s)), (5, int(s))]
    if s in ROMAN_ALL: out += [(3, ROMAN_ALL.index(s) + 1), (6, ROMAN_ALL.index(s) + 1)]
    if s.islower() and s.isalpha():
        if len(s) == 1: out.append((1, ord(s) - 96))
        elif len(set(s)) == 1: out.append((1, 26 * (len(s) - 1) + ord(s[0]) - 96))   # (aa), (bb)
    if s.isupper() and s.isalpha() and len(s) == 1: out.append((4, ord(s) - 64))
    return out

def place(stack, lab):
    """stack: [(level, label, ordinal)] from the top of the path down."""
    rs = readings(lab[1:-1])
    if not rs: return stack + [(99, lab, 0)]
    at = {lv: (i, o) for i, (lv, _, o) in enumerate(stack)}
    depth = stack[-1][0] if stack else 0
    # the first child of the level just above wins over a successor further up: (i) after (h)(1) is roman, not the letter
    if any(lv == depth + 1 and o == 1 for lv, o in rs): return stack + [(depth + 1, lab, 1)]
    # the next in a sequence already on the path, deepest first
    for lv, o in sorted(rs, key=lambda r: -r[0]):
        if lv in at and at[lv][1] == o - 1: return stack[:at[lv][0]] + [(lv, lab, o)]
    # the first child of the deepest level, at the nearest level below it
    firsts = [(lv, o) for lv, o in rs if o == 1 and lv > depth]
    if firsts:
        lv = min(lv for lv, _ in firsts); return stack + [(lv, lab, 1)]
    # otherwise: the shallowest reading, cutting the path there
    lv, o = min(rs)
    keep = [x for x in stack if 0 < x[0] < lv]                # (a lettered paragraph also ends a run of definitions)
    return keep + [(lv, lab, o)]

def path_paragraphs(paragraphs):
    out, cur, stack, seen = [], None, [], {}
    for p in paragraphs:
        if p["section"] != cur: cur, stack, seen = p["section"], [], {}
        if p["label"] == "":
            # A definition ("Marketing means", "Payment means:", "Marketing:") is a paragraph of its own, named by its
            # term, and the numbered items under it are its: 164.501[Marketing](1)(i). Other unlabelled text is not pathed.
            d = re.match(r"^([A-Z].{1,160}?)(?: means\b| stands for\b| refers to\b| has the (?:same )?meaning\b| is (?:defined|any|the|a|an)\b|:)", p["text"])
            if d and len(re.split(r",\s*(?:as|when) used\b", d.group(1))[0].split()) > (6 if d.group(0).endswith(":") else 14): d = None   # a term is a few words, not an introductory sentence
            if d and not re.match(r"^(As used|Except as|For purposes|The following|The requirements)", p["text"]):
                term = re.sub(r"\s*\((?:as defined|as used|including)[^)]*(?:\)[^)]*)*\)\s*$", "", d.group(1)).strip(" ,")
                term = re.split(r",\s*(?:as|when) used\b", term)[0].strip(" ,")    # "Public health, as used in the terms ..."
                stack = [(0, f"[{term}]", 0)]
                rest = p["text"][d.end():].lstrip()                              # "Business associate: (1) Except as ..."
                lead = re.match(r"^((?:\([a-zA-Z0-9]+\)\s*)+)", rest) if d.group(0).endswith(":") else None
                if lead:
                    for c in re.findall(r"\([a-zA-Z0-9]+\)", lead.group(1)): stack = place(stack, c)
                path = "".join(l for _, l, _ in stack); oid = cur + path; seen[oid] = seen.get(oid, 0) + 1
                out.append({"section": cur, "path": path, "id": oid if seen[oid] == 1 else f"{oid}#{seen[oid]}", "text": p["text"]}); continue
            stack = []
            out.append({"section": cur, "path": "", "text": p["text"]}); continue
        for c in re.findall(r"\([a-zA-Z0-9]+\)", p["label"]): stack = place(stack, c)
        path = "".join(l for _, l, _ in stack); oid = cur + path; seen[oid] = seen.get(oid, 0) + 1
        row = {"section": cur, "path": path, "id": oid if seen[oid] == 1 else f"{oid}#{seen[oid]}", "text": p["text"]}
        if seen[oid] > 1: row["orig_id"] = oid
        out.append(row)
    return out

# ---------------------------------------------------------------- the guidance
def guidance_text(raw):
    pdf = os.path.join(raw, "hhs_deid_guidance.pdf")
    if not shutil.which("pdftotext"): return None
    return subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, check=True).stdout.decode("utf-8")

def parse_guidance(text):
    lines = []
    for ln in text.split("\n"):
        if ln.strip().startswith("Guidance on De-identification of Protected Health Information"): continue   # page header
        if ln.strip().isdigit(): continue                                                                 # page and footnote numbers
        lines.append(re.sub(r"\s+", " ", ln).rstrip())
    head = re.compile(r"^(\d)\. ?(\d+)\. (.*)$")
    i = max(i for i, l in enumerate(lines) if l == "1. Overview")      # the body, after the table of contents
    secs = []
    while i < len(lines):
        m = head.match(lines[i])
        if m:
            title = [m.group(3)]; i += 1
            while i < len(lines) and lines[i].strip() != "": title.append(lines[i].strip()); i += 1
            secs.append({"id": f"G{m.group(1)}.{m.group(2)}", "title": " ".join(title), "lines": []}); continue
        if secs: secs[-1]["lines"].append(lines[i])
        i += 1
    out = []
    for s in secs:
        t = "\n".join(s["lines"]).strip()
        cites = sorted(set(re.findall(r"§\s*(16[04]\.\d{3}(?:\([a-zA-Z0-9]+\))*)", t)))
        out.append({"id": s["id"], "title": s["title"], "text": t, "cites": cites})
    return out

# ---------------------------------------------------------------- chunks, graph, census
def chunks_of(t):
    out, s = [], 0
    while s < len(t):
        out.append(t[s:s + WINDOW])
        if s + WINDOW >= len(t): break
        s += STRIDE
    return out

def csv_text(header, rows):
    buf = io.StringIO(newline=""); w = csv.writer(buf); w.writerow(header); w.writerows(rows); return buf.getvalue()

def build(raw, existing_text=None):
    files = {}
    sections, paragraphs = parse_regulation(raw); pathed = path_paragraphs(paragraphs)
    text = guidance_text(raw)
    if text is None:
        if existing_text is None: sys.exit("pdftotext is not installed and text/hhs_deid_guidance.txt is not there to fall back on")
        print("pdftotext not found: keeping the existing text/hhs_deid_guidance.txt"); text = existing_text
    guidance = parse_guidance(text)
    J = lambda o: json.dumps(o, indent=1)
    files["text/hhs_deid_guidance.txt"] = text
    files["sections/ecfr_sections.json"] = J(sections)
    files["sections/ecfr_paragraphs.json"] = J(paragraphs)
    files["sections/ecfr_paragraphs_pathed.json"] = J(pathed)
    files["sections/guidance_sections.json"] = J(guidance)
    files["sections/safe_harbor_identifiers.json"] = J([{"id": p["id"], "letter": m.group(1), "text": p["text"]} for p in pathed
        for m in [re.match(r"^164\.514\(b\)\(2\)\(i\)\(([A-R])\)", p.get("id", ""))] if m])
    rows = []
    for s in sections:
        for i, c in enumerate(chunks_of(s["text"])):
            rows.append({"id": f"{s['id']}#{i}", "doc": "45CFR", "section": s["id"], "title": s["title"], "subpart": s["subpart_title"], "text": c})
    for g in guidance:
        for i, c in enumerate(chunks_of(g["text"])):
            rows.append({"id": f"{g['id']}#{i}", "doc": "HHS-DEID-2012", "section": g["id"], "title": g["title"], "subpart": "Guidance", "text": c})
    files["chunks/chunks.jsonl"] = "".join(json.dumps(r) + "\n" for r in rows)
    ided = [p for p in pathed if "id" in p]; ids = {p["id"] for p in ided}; sid = {s["id"] for s in sections}
    files["graph/nodes_document.csv"] = csv_text(["id", "title"], [["45CFR", "45 CFR Parts 160 and 164 (eCFR 2026-01-01)"],
                                                                   ["HHS-DEID-2012", "HHS Guidance on De-identification of PHI (Nov 26 2012)"]])
    files["graph/nodes_section.csv"] = csv_text(["id", "part", "subpart", "subpart_title", "title", "text"],
        [[s["id"], s["part"], s["subpart"], s["subpart_title"], s["title"], s["text"]] for s in sections])
    files["graph/sections.csv"] = csv_text(["id", "part", "subpart", "subpart_title", "title", "n_paras", "chars"],
        [[s["id"], s["part"], s["subpart"], s["subpart_title"], s["title"], s["n_paras"], len(s["text"])] for s in sections])
    files["graph/nodes_paragraph.csv"] = csv_text(["id", "section", "path", "text"], [[p["id"], p["section"], p["path"], p["text"]] for p in ided])
    files["graph/edges_contains.csv"] = csv_text(["section", "paragraph"], [[p["section"], p["id"]] for p in ided])
    parent = []
    for p in ided:
        if "#" in p["id"]: continue                       # a repeated id has no parent edge: the parent would be ambiguous
        comps = re.findall(r"\[[^\]]+\]|\([a-zA-Z0-9]+\)", p["path"])
        if len(comps) >= 2 and p["section"] + "".join(comps[:-1]) in ids: parent.append([p["id"], p["section"] + "".join(comps[:-1])])
    files["graph/edges_parent.csv"] = csv_text(["paragraph", "parent"], parent)
    refs = sorted({(s["id"], m) for s in sections for m in re.findall(r"§+\s*(16[04]\.\d{3})", s["text"]) if m != s["id"] and m in sid})
    files["graph/edges_references.csv"] = csv_text(["from_section", "to_section"], [list(r) for r in refs])
    files["graph/section_refs.csv"] = csv_text(["from", "to"], [list(r) for r in refs])
    files["graph/nodes_guidance.csv"] = csv_text(["id", "title", "text"], [[g["id"], g["title"], g["text"]] for g in guidance])
    files["graph/edges_cites.csv"] = csv_text(["guidance", "target"],
        [list(c) for c in sorted((g["id"], c) for g in guidance for c in g["cites"] if c in ids or c in sid)])
    grefs = []
    for g in guidance:
        for m in re.findall(r"[Ss]ection ?(\d\.\d+)", g["text"]):
            if "G" + m != g["id"] and [g["id"], "G" + m] not in grefs: grefs.append([g["id"], "G" + m])
    files["graph/edges_guidance_refs.csv"] = csv_text(["from", "to"], grefs)
    dhc = os.path.join(raw, "dhc.json")
    if os.path.exists(dhc):
        d = json.load(open(dhc, encoding="utf-8")); hdr = d[0]; zi, pi = hdr.index("zip code tabulation area"), hdr.index("P1_001N")
        z3 = {}
        for r in d[1:]: z3[r[zi][:3]] = z3.get(r[zi][:3], 0) + int(r[pi])
        files["graph/zip3_2020.json"] = files["raw/zip3_2020.json"] = json.dumps({k: z3[k] for k in sorted(z3)}, indent=0)
    return files

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--corpus", default=os.environ.get("HIPAA_CORPUS") or os.path.join(os.path.dirname(__file__), "..", "data", "hipaa-corpus"))
    ap.add_argument("--check", action="store_true", help="compare with the files on disk instead of writing them"); a = ap.parse_args()
    corpus = os.path.abspath(a.corpus); raw = os.path.join(corpus, "raw")
    if not os.path.isdir(raw): sys.exit(f"no corpus at {corpus} (set HIPAA_CORPUS or --corpus)")
    tp = os.path.join(corpus, "text", "hhs_deid_guidance.txt")
    files = build(raw, open(tp, encoding="utf-8").read() if os.path.exists(tp) else None)
    if a.check:
        bad = 0
        for rel, content in files.items():
            p = os.path.join(corpus, rel); same = os.path.exists(p) and open(p, "rb").read() == content.encode("utf-8")
            print(f"{'same' if same else 'DIFFERS' if os.path.exists(p) else 'missing'}  {rel}"); bad += not same
        sys.exit(1 if bad else 0)
    for rel, content in files.items():
        p = os.path.join(corpus, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "wb").write(content.encode("utf-8")); print("wrote", rel, len(content), "chars")

if __name__ == "__main__": main()
