// The room, drawn. It knows nothing about graphs, rules or networks: it is
// handed a backend and draws what the backend says.
//
// A backend is:
//   me                the player's name
//   state()           everything to draw, as plain data (see below)
//   move(dx, dy)      ask to move one cell
//   subscribe(fn)     call fn whenever state() would return something new
//   rejoin()          start again from nothing, after being booted
//
// state() returns:
//   { width, height, where, T, positions: [[author, { x, y, seq, step }]],
//     inbox: [{ id, seq, from, to, text }], outbox: [same],
//     lastPush: { ms, triples } | null, error: string,
//     booted: true once the world has been reset under this player,
//     extra: [[label, value]]   more rows for the "Global graph" panel }
//
// In a browser tab the backend holds the graph itself. In the desktop app it
// is a bridge to the main process, where the graph lives in a Relate chunk.

const $ = (id) => document.getElementById(id);

function colour(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 70% 62%)`;
}

export function startView(backend) {
  const me = backend.me;
  const first = backend.state();
  const W = first.width, H = first.height;

  const grid = $("grid");
  grid.replaceChildren();
  for (let i = 0; i < W * H; i++) grid.appendChild(document.createElement("i"));
  $("who").innerHTML = `You are <b></b>`;
  $("who").querySelector("b").textContent = me;

  const avatars = new Map();     // author → element
  const logged = new Set();      // step ids already in the log
  let firstDraw = true;

  // A box is redrawn only when its contents change, so the list does not
  // flicker and a new message can be picked out.
  const shown = { inbox: "", outbox: "" }, known = { inbox: new Set(), outbox: new Set() };
  let boxesPrimed = false;
  function drawBox(id, messages, who) {
    const key = messages.map(m => `${m.id}:${m.seq}`).join("|");
    if (key === shown[id]) return;
    shown[id] = key;
    $(id + "Count").textContent = messages.length || "";
    const items = messages.slice(0, 30).map((m) => {
      const [word, name] = who(m);
      const li = document.createElement("li");
      li.style.setProperty("--c", colour(name || ""));
      li.innerHTML = `<span class="sw"></span><span class="text"></span><span class="who"></span><span class="seq"></span>`;
      li.querySelector(".text").textContent = m.text;
      li.querySelector(".who").textContent = `${word} ${name}`;
      li.querySelector(".seq").textContent = m.seq === null ? "sending…" : `seq ${m.seq}`;
      if (boxesPrimed && !known[id].has(m.id)) li.className = "new";
      known[id].add(m.id);
      return li;
    });
    if (!items.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = id === "inbox" ? "Nobody has said hi yet." : "Share a cell with someone to say hi.";
      items.push(li);
    }
    $(id).replaceChildren(...items);
  }

  // The extra rows a backend adds to the panel are rebuilt when they change.
  let extraShown = "";
  function drawExtra(extra) {
    const key = JSON.stringify(extra || []);
    if (key === extraShown) return;
    extraShown = key;
    for (const el of [...$("facts").querySelectorAll(".extra")]) el.remove();
    for (const [label, value] of extra || []) {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.className = dd.className = "extra";
      dt.textContent = label; dd.textContent = value;
      $("facts").append(dt, dd);
    }
  }

  function draw() {
    const s = backend.state();
    const positions = new Map(s.positions);

    for (const [author, p] of positions) {
      let el = avatars.get(author);
      if (!el) {
        el = document.createElement("div");
        el.className = "avatar" + (author === me ? " me" : "");
        el.style.setProperty("--c", colour(author));
        el.innerHTML = `<span class="name"></span><span class="dot"></span>`;
        el.querySelector(".name").textContent = author;
        $("room").appendChild(el);
        avatars.set(author, el);
      }
      el.style.left = (p.x / W * 100) + "%";
      el.style.top = (p.y / H * 100) + "%";
      el.classList.toggle("pending", p.seq === null);
    }

    $("players").replaceChildren(...[...positions].sort(([a], [b]) => a.localeCompare(b)).map(([author, p]) => {
      const li = document.createElement("li");
      li.style.setProperty("--c", colour(author));
      li.innerHTML = `<span class="sw"></span><span class="n"></span><span class="pos"></span>`;
      li.querySelector(".n").textContent = author + (author === me ? " (you)" : "");
      li.querySelector(".pos").textContent = `${p.x}, ${p.y}`;
      return li;
    }));

    // Log moves once they have a seq. On the first draw, mark what is already
    // there as seen instead of replaying history.
    const landed = [...positions].filter(([, p]) => p.seq !== null).sort((a, b) => a[1].seq - b[1].seq);
    for (const [author, p] of landed) {
      if (logged.has(p.step)) continue;
      logged.add(p.step);
      if (firstDraw) continue;
      const li = document.createElement("li");
      li.innerHTML = `<span class="seq"></span> <b></b> to <span class="xy"></span>`;
      li.querySelector(".seq").textContent = `seq ${p.seq}`;
      li.querySelector("b").textContent = author;
      li.querySelector(".xy").textContent = `${p.x}, ${p.y}`;
      $("log").prepend(li);
      while ($("log").children.length > 40) $("log").lastChild.remove();
    }
    firstDraw = false;

    drawBox("inbox", s.inbox, (m) => ["from", m.from]);
    drawBox("outbox", s.outbox, (m) => ["to", m.to]);
    boxesPrimed = true;

    $("where").textContent = s.where || "…";
    $("T").textContent = s.T;
    const mine = positions.get(me);
    $("mine").textContent = !mine ? "none yet" : mine.seq === null ? "sending…" : `seq ${mine.seq}`;
    $("push").textContent = s.lastPush ? `${s.lastPush.triples} triples in ${s.lastPush.ms} ms` : "none yet";
    drawExtra(s.extra);
    $("error").textContent = s.booted ? "" : (s.error || "");
    if (s.booted && $("booted").hidden) {
      $("booted").hidden = false;
      $("room").style.opacity = ".35";
      $("rejoin").focus();
    }
  }
  $("rejoin").addEventListener("click", () => backend.rejoin());

  const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
                 w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  window.addEventListener("keydown", (e) => {
    const d = KEYS[e.key] || KEYS[e.key.toLowerCase()];
    if (!d || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === "INPUT") return;
    e.preventDefault();
    backend.move(d[0], d[1]);
  });
  $("pad").addEventListener("click", (e) => {
    const d = e.target.dataset.d;
    if (d) backend.move(...d.split(",").map(Number));
  });

  backend.subscribe(draw);
  draw();
  $("room").focus();
  return { draw };
}
