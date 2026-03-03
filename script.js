
const memCache = new Map();

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function cacheKeyForPokemon(nameOrId) {
  return `pokeapi:pokemon:${String(nameOrId).toLowerCase().trim()}`;
}

function readLocalCache(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const { ts, data } = parsed;
    if (!ts || !data) return null;

    if (Date.now() - ts > CACHE_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

function writeLocalCache(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // If storage is full/blocked, just fail silently.
  }
}

async function fetchPokemon(nameOrId) {
  const query = String(nameOrId).toLowerCase().trim();
  if (!query) throw new Error("Enter a Pokemon name or ID.");

  const key = cacheKeyForPokemon(query);


  if (memCache.has(key)) return memCache.get(key);


  const local = readLocalCache(key);
  if (local) {
    memCache.set(key, local);
    return local;
  }


  const url = `https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(query)}`;
  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Pokemon not found: "${query}"`);
  }

  const data = await res.json();
  memCache.set(key, data);
  writeLocalCache(key, data);
  return data;
}


const els = {
  query: document.getElementById("query"),
  findBtn: document.getElementById("findBtn"),
  addBtn: document.getElementById("addBtn"),
  status: document.getElementById("status"),
  img: document.getElementById("pokeImg"),
  audio: document.getElementById("pokeAudio"),
  move1: document.getElementById("move1"),
  move2: document.getElementById("move2"),
  move3: document.getElementById("move3"),
  move4: document.getElementById("move4"),
  teamBody: document.getElementById("teamBody"),
};

let currentPokemon = null;


const TEAM_MAX = 6;
const team = [];

function setStatus(msg) {
  els.status.textContent = msg || "";
}

function clearPreview() {
  currentPokemon = null;
  els.img.src = "";
  els.img.alt = "";
  els.audio.removeAttribute("src");
  els.audio.load();
  fillMoves([], true);
}

function makeOption(value, text) {
  const opt = document.createElement("option");
  opt.value = value;
  opt.textContent = text;
  return opt;
}

function fillOneSelect(selectEl, moves, keepPlaceholder) {
  selectEl.innerHTML = "";

  
  selectEl.appendChild(makeOption("", keepPlaceholder ? "-- choose a move --" : ""));

  for (const m of moves) {
    selectEl.appendChild(makeOption(m, m));
  }
}

function fillMoves(moveNames, resetAll = false) {

  const sorted = [...moveNames].sort((a, b) => a.localeCompare(b));

  const prev = resetAll
    ? ["", "", "", ""]
    : [els.move1.value, els.move2.value, els.move3.value, els.move4.value];

  fillOneSelect(els.move1, sorted, true);
  fillOneSelect(els.move2, sorted, true);
  fillOneSelect(els.move3, sorted, true);
  fillOneSelect(els.move4, sorted, true);


  els.move1.value = prev[0];
  els.move2.value = prev[1];
  els.move3.value = prev[2];
  els.move4.value = prev[3];
}

function bestSprite(poke) {
  
  return (
    poke?.sprites?.versions?.["generation-v"]?.["black-white"]?.animated?.front_default ||
    poke?.sprites?.front_default ||
    poke?.sprites?.other?.["official-artwork"]?.front_default ||
    ""
  );
}

function cryUrl(poke) {

  return poke?.cries?.latest || poke?.cries?.legacy || "";
}

function renderPokemon(poke) {
  currentPokemon = poke;


  const sprite = bestSprite(poke);
  if (sprite) {
    els.img.src = sprite;
    els.img.alt = poke.name;
  } else {
    els.img.src = "";
    els.img.alt = "";
  }


  const c = cryUrl(poke);
  if (c) {
    els.audio.src = c;
    els.audio.load();
  } else {
    els.audio.removeAttribute("src");
    els.audio.load();
  }


  const moveNames = (poke.moves || [])
    .map((m) => m?.move?.name)
    .filter(Boolean);

  fillMoves(moveNames, true);

  setStatus(`Loaded: ${poke.name} (#${poke.id})`);
}

function selectedMoves() {
  const picks = [els.move1.value, els.move2.value, els.move3.value, els.move4.value]
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  
  return [...new Set(picks)];
}

function renderTeam() {
  els.teamBody.innerHTML = "";

  for (const member of team) {
    const tr = document.createElement("tr");

    const tdPoke = document.createElement("td");
    const wrap = document.createElement("div");
    wrap.className = "team-poke";

    const img = document.createElement("img");
    img.src = member.sprite || "";
    img.alt = member.name;

    const label = document.createElement("div");
    label.textContent = `${member.name} (#${member.id})`;

    wrap.appendChild(img);
    wrap.appendChild(label);
    tdPoke.appendChild(wrap);

    const tdMoves = document.createElement("td");
    const ul = document.createElement("ul");
    for (const mv of member.moves) {
      const li = document.createElement("li");
      li.textContent = mv;
      ul.appendChild(li);
    }
    tdMoves.appendChild(ul);

    tr.appendChild(tdPoke);
    tr.appendChild(tdMoves);
    els.teamBody.appendChild(tr);
  }
}

async function onFind() {
  const q = els.query.value;
  setStatus("Loading...");
  try {
    const poke = await fetchPokemon(q);
    renderPokemon(poke);
  } catch (err) {
    clearPreview();
    setStatus(err?.message || "Error loading Pokemon.");
  }
}

function onAddToTeam() {
  if (!currentPokemon) {
    setStatus("Find a Pokemon first.");
    return;
  }

  if (team.length >= TEAM_MAX) {
    setStatus(`Team is full (max ${TEAM_MAX}).`);
    return;
  }

  const moves = selectedMoves();
  if (moves.length === 0) {
    setStatus("Pick at least one move before adding to team.");
    return;
  }

  team.push({
    id: currentPokemon.id,
    name: currentPokemon.name,
    sprite: bestSprite(currentPokemon),
    moves,
  });

  renderTeam();
  setStatus(`Added ${currentPokemon.name} to team.`);
}


els.findBtn.addEventListener("click", onFind);
els.addBtn.addEventListener("click", onAddToTeam);


els.query.addEventListener("keydown", (e) => {
  if (e.key === "Enter") onFind();
});


fillMoves([], true);
