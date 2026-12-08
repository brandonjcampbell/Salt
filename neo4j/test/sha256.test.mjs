import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { sha256hex } from "../engine/sha256.mjs";

const ref = (s) => createHash("sha256").update(s).digest("hex");

test("matches the reference on known inputs", () => {
  assert.equal(sha256hex(""), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(sha256hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("matches node:crypto across block boundaries and non-ASCII", () => {
  for (const n of [1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 5000]) {
    const s = "x".repeat(n);
    assert.equal(sha256hex(s), ref(s), `length ${n}`);
  }
  for (const s of ["é", "héllo wörld", "日本語", "😀 emoji", '[["a:Position#lib","UPDATES#lib","h:Position#lib",{"seq":"n"}]]']) {
    assert.equal(sha256hex(s), ref(s), s);
  }
});
