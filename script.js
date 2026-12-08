// ---------- SETTINGS ----------

// The six strings. Each one carries a piece of the sentence.
const STRINGS = [
  { clause: "The strongest trainers are not the ones who", target: 30, start: 5 },
  { clause: "catch the most,",                             target: 55, start: 95 },
  { clause: "but the ones who keep showing up",            target: 70, start: 10 },
  { clause: "and are patient enough",                      target: 40, start: 90 },
  { clause: "to wait for",                                 target: 85, start: 15 },
  { clause: "what they are becoming.",                     target: 50, start: 92 }
];

const TOLERANCE = 3;   // how close a slider must be to count as "in tune"
const ZONE_HALF = 12;  // how wide the gold catch zone is (on a 0 to 100 scale)

// Encounter a real Pokemon from the National Pokedex.
const POKEDEX_MAX = 1025;
const POKEDEX_API = "https://pokeapi.co/api/v2/pokemon";
let encounterRequest = 0;

// ---------- GAME STATE ----------

const state = {
  balls: 0,              // balls the player can throw
  sentenceSeen: false,   // has the full sentence been shown yet?
  returnTo: "throw",     // where to go after tuning finishes
  touched: false,        // has the player moved any slider?
  throwing: false,       // is a throw in progress?
  markerPos: 50,         // where the moving marker is right now (0 to 100)
  pokemon: null,         // the Pokemon in the current encounter
  lastPokemonId: null
};

// Short helper so we don't type document.getElementById everywhere
const $ = id => document.getElementById(id);

// ---------- BUILD THE NECK (once) ----------

const neck = $("neck");

STRINGS.forEach((s, i) => {
  s.locked = false;

  const row = document.createElement("div");
  row.className = "string";
  row.innerHTML = `
    <div class="label">String ${i + 1}</div>
    <div>
      <div class="wire wobble" id="wire${i}"></div>
      <div class="meter">
        <div class="tick" style="left:${s.target}%"></div>
        <div class="pointer" id="pointer${i}"></div>
      </div>
      <input type="range" min="0" max="100" id="slider${i}" aria-label="Tune string ${i + 1}">
      <p class="clause" id="clause${i}">${s.clause}</p>
    </div>`;
  neck.appendChild(row);

  // While dragging: move the dot and blur or focus the words
  $("slider" + i).addEventListener("input", () => tune(i));
  // When the player lets go: the string rings
  $("slider" + i).addEventListener("change", () => pluck(i));
  // Clicking the wire also makes it ring
  $("wire" + i).addEventListener("click", () => { if (!s.locked) pluck(i); });
});

// ---------- TUNING ----------

// Put every string back to its starting, out-of-tune position
function resetStrings() {
  STRINGS.forEach((s, i) => {
    s.locked = false;
    const slider = $("slider" + i);
    slider.disabled = false;
    slider.value = s.start;
    $("pointer" + i).style.left = s.start + "%";
    const clause = $("clause" + i);
    clause.classList.remove("locked");
    clause.style.filter = "blur(6px)";
    $("wire" + i).classList.add("wobble");
  });
  state.touched = false;
  updateTuneMessage();
}

// Runs every time a slider moves
function tune(i) {
  const s = STRINGS[i];
  if (s.locked) return;

  state.touched = true;
  const value = +$("slider" + i).value;
  const distance = Math.abs(value - s.target);

  $("pointer" + i).style.left = value + "%";
  // The closer to the target, the clearer the words
  $("clause" + i).style.filter = `blur(${Math.min(6, distance / 5)}px)`;

  if (distance <= TOLERANCE) lock(i);
  updateTuneMessage();
}

//A string is in tune. It stays in tune.
function lock(i) {
  const s = STRINGS[i];
  s.locked = true;

  const slider = $("slider" + i);
  slider.value = s.target;
  slider.disabled = true;
  $("pointer" + i).style.left = s.target + "%";

  const clause = $("clause" + i);
  clause.style.filter = "none";
  clause.classList.add("locked");
  $("wire" + i).classList.remove("wobble");

  pluck(i);

  //When the last string locks, wait a moment, then continue
  if (STRINGS.every(x => x.locked)) setTimeout(tuned, 900);
}

//Make a string vibrate. Removing and re-adding the class lets it play again.
function pluck(i) {
  const wire = $("wire" + i);
  wire.classList.remove("ring");
  void wire.offsetWidth; // forces the browser to restart the animation
  wire.classList.add("ring");
}

function updateTuneMessage() {
  const locked = STRINGS.filter(s => s.locked).length;
  let msg;
  if (locked === 6) msg = "All six strings are in tune!";
  else if (locked > 0) msg = `${locked} of 6 in tune. Keep going.`;
  else if (state.touched) msg = "Keep going. Each string you tune brings its words into focus.";
  else if (state.sentenceSeen) msg = "You need a ball. Tune all six strings to get one.";
  else msg = "Tune all six strings to begin your journey.";
  $("tune-msg").textContent = msg;
}

//Called when all six strings are in tune: the player earns a ball
function tuned() {
  if (!STRINGS.every(s => s.locked)) return; // the page was reset in the meantime

  state.balls++;
  updateHud();

  if (!state.sentenceSeen) {
    state.sentenceSeen = true;
    $("full-sentence").textContent = STRINGS.map(s => s.clause).join(" ");
    goTo("sentence");
  } else {
    goTo(state.returnTo);
  }
}

//Start a fresh round of tuning, and remember where to go afterwards
function startTune(next) {
  state.returnTo = next;
  resetStrings();
  goTo("tune");
}

// ---------- SCENES ----------
//Show one scene and hide the rest. Some scenes need setting up first.
function goTo(name) {
  if (name === "throw") setupThrow();
  if (name === "tune") updateTuneMessage();

  document.querySelectorAll(".scene").forEach(s => {
    s.classList.toggle("active", s.id === "scene-" + name);
  });
  updateHud();
}

function updateHud() {
  $("balls").textContent = state.balls;
}

//Get the throw scene ready: hidden creature, fresh ball, correct message
function setupThrow() {
  state.throwing = false;

  $("ball").className = "ball";
  $("throw-creature").className = "creature hidden bob";
  $("throw-creature").innerHTML = "";
  $("throw-name").textContent = "???";
  $("throw-pokedex").textContent = "National Pokedex";

  const btn = $("throw-btn");
  btn.disabled = true;

  if (state.balls > 0) {
    $("throw-msg").textContent = "Finding a Pokemon...";
    btn.textContent = "Throw ball";
  } else {
    $("throw-msg").textContent = "You have no balls left. Tune the strings to get one.";
    btn.textContent = "Tune for a ball";
    btn.disabled = false;
  }

  loadRandomPokemon();
}

function formatPokemonName(name) {
  return name
    .split("-")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

async function loadRandomPokemon() {
  const request = ++encounterRequest;

  let id = Math.floor(Math.random() * POKEDEX_MAX) + 1;
  if (POKEDEX_MAX > 1) {
    while (id === state.lastPokemonId) {
      id = Math.floor(Math.random() * POKEDEX_MAX) + 1;
    }
  }

  try {
    const response = await fetch(`${POKEDEX_API}/${id}`);
    if (!response.ok) throw new Error(`PokeAPI returned ${response.status}`);
    const data = await response.json();
    if (request !== encounterRequest) return;

    state.lastPokemonId = data.id;
    state.pokemon = {
      id: data.id,
      name: formatPokemonName(data.name),
      image: data.sprites.other?.["official-artwork"]?.front_default ||
        data.sprites.front_default ||
        null
    };

    if (state.pokemon.image) {
      $("throw-creature").innerHTML =
        `<img src="${state.pokemon.image}" alt="">`;
    } else {
      $("throw-creature").textContent = "Pokemon unavailable";
    }
    $("throw-pokedex").textContent = `National Pokedex #${data.id}`;

    if (state.balls > 0) {
      $("throw-msg").textContent = "Stop the marker inside the gold zone, then throw.";
      $("throw-btn").disabled = false;
    }
  } catch (error) {
    if (request !== encounterRequest) return;
    state.pokemon = null;
    $("throw-msg").textContent = "Could not load a Pokemon. Try again.";
    $("throw-creature").textContent = "No Pokemon found";
  }
}

// ---------- THE MOVING MARKER ----------
//Runs forever, but only moves the marker while the throw scene is showing
function markerLoop(now) {
  const throwScene = $("scene-throw");
  if (!state.throwing && throwScene.classList.contains("active")) {
    // Swings smoothly between 0 and 100
    state.markerPos = 50 + 50 * Math.sin(now / 450);
    $("marker").style.left = state.markerPos + "%";
  }
  requestAnimationFrame(markerLoop);
}
requestAnimationFrame(markerLoop);

// ---------- THROWING ----------
function throwBall() {
  if (state.throwing) return;

  // No balls: go and tune for one instead
  if (state.balls === 0) {
    startTune("throw");
    return;
  }

  state.throwing = true;
  state.balls--;
  updateHud();

  const hit = Math.abs(state.markerPos - 50) <= ZONE_HALF;
  const ball = $("ball");

  $("throw-btn").disabled = true;
  $("throw-msg").textContent = "The ball is flying...";
  ball.classList.add("thrown");

  setTimeout(() => {
    if (hit) {
      // Caught: the ball shakes three times, then the creature is revealed
      ball.classList.add("shaking");
      $("throw-msg").textContent = "The ball is shaking...";
      setTimeout(caught, 2000);
    } else {
      // Missed: the creature breaks free and runs back into the grass
      ball.classList.add("missed");
      $("throw-creature").classList.add("escaped");
      $("throw-msg").textContent = "It broke free! Tune the strings to get a new ball.";
      setTimeout(() => {
        state.throwing = false;
        startTune("throw"); // a miss means tuning again for a new ball
      }, 1500);
    }
  }, 700);
}

// - CAUGHT -
function caught() {
  if (!state.pokemon) {
    $("throw-msg").textContent = "Could not load a Pokemon. Try again.";
    state.throwing = false;
    setupThrow();
    return;
  }

  $("caught-creature").innerHTML = state.pokemon.image
    ? `<img src="${state.pokemon.image}" alt="${state.pokemon.name}">`
    : `<p>${state.pokemon.name}</p>`;
  $("caught-creature").className = "creature bob";
  $("caught-name").textContent = state.pokemon.name;
  $("caught-pokedex").textContent = `National Pokedex #${state.pokemon.id}`;
  goTo("caught");
}

// ---------- BUTTONS ----------

$("reset").addEventListener("click", resetStrings);
$("to-grass").addEventListener("click", () => goTo("grass"));
$("look").addEventListener("click", () => goTo("throw"));
$("throw-btn").addEventListener("click", throwBall);

$("restart").addEventListener("click", () => {
  state.balls = 0;
  state.sentenceSeen = false;
  startTune("throw");
});



startTune("sentence"); // the first tuning leads to the sentence
