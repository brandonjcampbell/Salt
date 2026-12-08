// Minimal client for Neo4j's HTTPS Query API (v2). No dependencies, and no
// fetch, so it runs on Node 14.8 and newer.
//
// Reads NEO4J_HTTP, NEO4J_USER, NEO4J_PASSWORD and NEO4J_DATABASE from the
// environment, or from a .env file in the working directory.

import { readFileSync, existsSync } from "node:fs";
import https from "node:https";
import http from "node:http";

function post(url, headers, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = (u.protocol === "http:" ? http : https).request(u, {
      method: "POST",
      headers: { ...headers, "Content-Length": Buffer.byteLength(body) },
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
    });
    req.setTimeout(30000, () => req.destroy(new Error(`timed out after 30s: ${u.host}`)));
    req.on("error", reject);
    req.end(body);
  });
}

export function loadEnv(path = ".env") {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

// For bulk loads made of MERGEs, which are safe to send again: retries a statement Aura timed out or was too busy
// for (HTTP 408, 429, 502, 503, 504), waiting longer each time. Not for anything that must not run twice.
export function patient(db, { tries = 6, log = (m) => console.log(m) } = {}) {
  return { ...db, async run(q, params) {
    for (let i = 1; ; i++) {
      try { return await db.run(q, params); }
      catch (e) { if (i >= tries || !/HTTP (408|429|502|503|504)/.test(String(e.message))) throw e;
        const wait = 2000 * i; log(`  Aura answered ${String(e.message).slice(0, 40)}; trying again in ${wait / 1000} s (${i} of ${tries - 1})`); await new Promise(r => setTimeout(r, wait)); }
    }
  } };
}

export class CypherError extends Error {
  constructor(code, message) { super(`${code}: ${message}`); this.code = code; }
}

export function connect(env = process.env) {
  const base = env.NEO4J_HTTP, user = env.NEO4J_USER || "neo4j", password = env.NEO4J_PASSWORD;
  const database = env.NEO4J_DATABASE || "neo4j";
  if (!base || !password) throw new Error("set NEO4J_HTTP and NEO4J_PASSWORD (see .env.example)");
  const url = `${base.replace(/\/$/, "")}/db/${database}/query/v2`;
  const auth = "Basic " + Buffer.from(`${user}:${password}`).toString("base64");

  // Runs one statement in its own transaction. Returns rows as objects.
  async function run(statement, parameters = {}) {
    const { status, text } = await post(url,
      { "Content-Type": "application/json", Accept: "application/json", Authorization: auth },
      JSON.stringify({ statement, parameters }));
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`HTTP ${status}: ${text.slice(0, 300)}`); }
    if (json.errors && json.errors.length) throw new CypherError(json.errors[0].code, json.errors[0].message);
    if (status < 200 || status >= 300) throw new Error(`HTTP ${status}: ${text.slice(0, 300)}`);
    const { fields = [], values = [] } = json.data || {};
    return values.map(row => Object.fromEntries(fields.map((f, i) => [f, row[i]])));
  }
  return { run };
}
