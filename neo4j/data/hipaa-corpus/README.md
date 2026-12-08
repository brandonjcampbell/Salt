# HIPAA de-identification corpus (for the Salt vs RAG vs GraphRAG comparison)

Built from raw/ by NeoSalt/scripts/deid-corpus.py (python scripts/deid-corpus.py; --check compares with these files byte for byte).
In git: raw/, this README and load_graphrag.cypher. text/, sections/, chunks/, graph/ and the vectors-*.json files are rebuilt, not committed:
run the parser once after a clone; the vectors are written on the first ingest or compare run.

raw/        source files: eCFR XML for 45 CFR Part 160 and Part 164 (2026-01-01 point-in-time), HHS de-identification guidance PDF (2012),
            dhc.json — 2020 Census DHC P1_001N by ZCTA (33,774 rows from the Census API); zip3_2020.json — summed by first three digits (894 areas)
text/       plain-text extraction of the guidance PDF
sections/   ecfr_sections.json (102 sections), ecfr_paragraphs_pathed.json (1,696 paragraphs with full CFR path ids, e.g. 164.514(b)(2)(i)(B)(1)),
            guidance_sections.json (25 numbered sections 1.1–3.10), safe_harbor_identifiers.json (the 18 identifiers A–R plus ZIP sub-items)
chunks/     chunks.jsonl — ~1200-char overlapping chunks tagged with doc/section/title, for the plain RAG setup
graph/      CSVs for the GraphRAG setup: Document, Section, Paragraph (with HAS_CHILD hierarchy), Guidance; CONTAINS, REFERENCES (162 inter-section
            cross-refs), CITES (guidance -> CFR paragraph), guidance intra-refs
load_graphrag.cypher   LOAD CSV script for the graph setup

Corpus size: ~340k chars of regulation (~85k tokens) + ~70k chars of guidance. Most-referenced sections: 164.502, 164.508, 164.512, 164.504, 164.514.
The Safe Harbor list lives at 164.514(b)(2)(i)(A)–(R); the actual-knowledge condition at 164.514(b)(2)(ii); re-identification codes at 164.514(c).
