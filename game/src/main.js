// TETHERLINE entry point: input, screens, and the screenshot states.
// Play: click a unit, click a white-ringed tile to stretch the ring,
// press 1 close the loop / 2 overextend / 3 drop anchor, E enemy turn,
// C codex, M campaign ledger, R restart battle, N next battle after a win.

import { chooseAnchor, chooseCloseLoop, chooseOverextend, enemyTurn, moveUnit, newBattle, newCampaign, relicDraft, takeRelic } from "./battle-state.js";
import { render, screenToTile } from "./render-board.js";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const logEl = document.getElementById("log");

const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let campaign = newCampaign();
let state = newBattle(1, campaign);
let screen = "battle";

if (shot === "resolution") {
  chooseCloseLoop(state);
  screen = "resolution";
} else if (shot === "codex") {
  screen = "codex";
} else if (shot === "ledger") {
  screen = "ledger";
}

function draw() {
  render(ctx, state, screen);
  if (logEl) {
    logEl.textContent = state.log.slice(-4).join("\n");
  }
  document.title = `TETHERLINE — battle ${state.spec.number} of 40, turn ${state.turn}`;
}

canvas.addEventListener("click", (event) => {
  if (screen !== "battle") {
    screen = "battle";
    draw();
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) / rect.width) * canvas.width;
  const py = ((event.clientY - rect.top) / rect.height) * canvas.height;
  const tile = screenToTile(px, py);
  const unitIndex = state.units.findIndex((u) => u.x === tile.x && u.y === tile.y);
  if (unitIndex >= 0) {
    state.selected = unitIndex;
  } else if (tile.x >= 0 && tile.y >= 0 && tile.x < state.cols && tile.y < state.rows) {
    moveUnit(state, state.selected, tile.x, tile.y);
  }
  draw();
});

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "1") {
    chooseCloseLoop(state);
    screen = "resolution";
  } else if (key === "2") {
    chooseOverextend(state);
    screen = "resolution";
  } else if (key === "3") {
    chooseAnchor(state);
    screen = "battle";
  } else if (key === "e") {
    enemyTurn(state);
    screen = "battle";
  } else if (key === "c") {
    screen = screen === "codex" ? "battle" : "codex";
  } else if (key === "m") {
    screen = screen === "ledger" ? "battle" : "ledger";
  } else if (key === "r") {
    state = newBattle(campaign.battle, campaign);
    screen = "battle";
  } else if (key === "n" && state.phase === "won" && campaign.battle < 40) {
    const draft = relicDraft(campaign);
    state.log.push(`Relic draft 1-of-3: ${draft.map((r, i) => `${i + 1} ${r.name} (${r.rule})`).join(" · ")} — taking ${draft[0].name}.`);
    takeRelic(campaign, 0);
    state = newBattle(campaign.battle, campaign);
    screen = "battle";
  } else if (key === "tab") {
    event.preventDefault();
    state.selected = (state.selected + 1) % state.units.length;
    screen = "battle";
  }
  draw();
});

draw();
