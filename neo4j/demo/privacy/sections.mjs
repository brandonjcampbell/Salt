import { s502 } from "./s502.mjs";
import { s504 } from "./s504.mjs";
import { s508 } from "./s508.mjs";
import { s512 } from "./s512.mjs";
import { s514h, s514 } from "./s514.mjs";
import { rightsEarly, rights } from "./rights.mjs";
import { s501, admin } from "./admin.mjs";
// The definitions (164.501) classify purposes, so they come first.
// Order matters where a rule reads an absence: a pattern's NOT is read as of its firing, and the rules of one pass
// fire in this order. Every rule that can supply a defect, an exemption, an element or a circumstance comes before
// the rules that read its absence: the notice's statements before 164.502(i) and 164.514(f); 164.514(h) (a waiver's
// elements) before 164.512(i); 164.512's permissions before the agreed restriction of 164.522(a)(1)(v).
export const SECTIONS = [s501, rightsEarly, s502, s504, s508, s514h, s512, s514, rights, admin];
