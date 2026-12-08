// Opens an app's stack and publishes what it starts from: the policy's bundle and the world it reads, each under
// its own author, into the app's world in Aura. After a wipe this sets the world up before anyone uses the app,
// and it says plainly if the record refuses anything. Safe to run again: nothing is published twice.
//
//   node scripts/stack-init.mjs                  deid, desk and airline
//   node scripts/stack-init.mjs deid             just that one
//
// The app itself must not be running: its Relate chunk is open in one process at a time.
import { openStack } from "../server/stack.mjs";

const APPS = {
  deid: async () => { const { seedGraph } = await import("../demo/deid/arms.mjs"); const { AUTHOR } = await import("../demo/deid/deid.physics.mjs"); return { author: AUTHOR, seed: seedGraph }; },
  desk: async () => { const { deskSeed, AUTHOR } = await import("../demo/desk/physics.mjs"); return { author: AUTHOR, seed: () => deskSeed("now") }; },
  airline: async () => { const { airlineSeed } = await import("../demo/policy/arms.mjs"); const { AUTHOR } = await import("../demo/policy/model.mjs"); return { author: AUTHOR, seed: airlineSeed }; },
};
const want = process.argv.slice(2).filter(a => !a.startsWith("--"));
let failed = 0;
for (const app of want.length ? want : Object.keys(APPS)) {
  if (!APPS[app]) { console.log(`${app}: no such app (${Object.keys(APPS).join(", ")})`); failed++; continue; }
  const { author, seed } = await APPS[app]();
  const stack = await openStack({ app, author, seed });
  const rec = await stack.commit();
  if (rec.error) { failed++; console.log(`  ${app}: NOT ALL RECORDED — ${rec.error}`); }
  else console.log(`  ${app}: ${rec.published ? `${rec.published.triples} statements published, under ${rec.published.authors.join(", ") || "nobody new"}` : "nothing published"} · local ${rec.local}`);
}
process.exit(failed ? 1 : 0);
