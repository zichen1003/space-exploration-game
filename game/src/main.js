// Starward — Survey of the Vela Drift. Bootstrap, game loop, input and HUD.
// The game is a single canvas plus a DOM HUD; all drawing lives in render.js,
// all rules in ship.js and survey.js, all places in world.js.
import { buildSector, WORLD_WIDTH, WORLD_HEIGHT, distance } from './world.js';
import { createShip, stepShip, nearestBody, canDock } from './ship.js';
import { createSurvey, scan, dock, stepSurvey, surveyPercent, isSurveyComplete } from './survey.js';
import { makeNebula, render } from './render.js';
import { stageShot } from './shots.js';
import {
  unlockAudio, toggleMute, playScan, playDock, playHit, playWin, playLose,
} from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot') || '';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const view = { w: 0, h: 0 };

const sector = buildSector(seed);
const ship = createShip();
const survey = createSurvey();
// The waystation starts charted (you launch from it), so count it found.
survey.found = sector.bodies.filter((b) => b.scanned).length;
const nebula = makeNebula(seed);

const game = {
  ship, sector, survey, nebula,
  sol: 1.0,
  time: 0,
  phase: 'title', // title | playing | won | lost
  navTarget: null,
  winStats: null,
  loseReason: '',
};
// A hook for play-testing: the whole state, readable from the console.
window.__game = game;

const el = (id) => document.getElementById(id);
const hud = {
  fuelBar: el('fuel-bar'), fuelNum: el('fuel-num'),
  hullBar: el('hull-bar'), hullNum: el('hull-num'),
  credits: el('credits'), survey: el('survey'), sol: el('sol'),
  nearest: el('nearest'), logList: el('log-list'),
  btnScan: el('btn-scan'), btnDock: el('btn-dock'), btnRescue: el('btn-rescue'),
  overlayTitle: el('overlay-title'), overlayWin: el('overlay-win'), overlayLose: el('overlay-lose'),
  winStats: el('win-stats'), loseTitle: el('lose-title'), loseStats: el('lose-stats'),
  status: el('status'),
};

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function showOverlay(which) {
  hud.overlayTitle.hidden = which !== 'title';
  hud.overlayWin.hidden = which !== 'won';
  hud.overlayLose.hidden = which !== 'lost';
}

function startGame() {
  unlockAudio();
  if (game.phase === 'title' || game.phase === 'won' || game.phase === 'lost') {
    // A fresh run: rebuild the sector from the same seed, reset the ship.
    const fresh = buildSector(seed);
    game.sector.bodies = fresh.bodies;
    game.sector.rocks = fresh.rocks;
    game.sector.stars = fresh.stars;
    Object.assign(ship, createShip());
    survey.log.length = 0;
    survey.scanCooldown = 0;
    survey.scanRing = null;
    survey.found = game.sector.bodies.filter((b) => b.scanned).length;
    survey.visited = 0;
    survey.collected = 0;
    survey.floats.length = 0;
    game.sol = 1.0;
    game.navTarget = null;
    game.phase = 'playing';
    showOverlay(null);
    survey.log.unshift({
      sol: game.sol,
      text: 'Survey launched from Halcyon Waystation. Chart all 12 worlds.',
      kind: 'info',
    });
  }
}

function endGame(won, reason) {
  game.phase = won ? 'won' : 'lost';
  if (won) {
    game.winStats = {
      sol: game.sol, credits: ship.credits,
      found: survey.found, visited: survey.visited, percent: surveyPercent(sector),
    };
    hud.winStats.textContent =
      `Surveyed ${game.winStats.found} of 12 worlds in ${game.sol.toFixed(1)} sols, ` +
      `landed on ${game.winStats.visited}, earned ${game.winStats.credits} credits.`;
    playWin();
    showOverlay('won');
  } else {
    game.loseReason = reason;
    hud.loseTitle.textContent = reason === 'hull'
      ? 'THE KESTREL BROKE APART' : 'ADRIFT IN THE DARK';
    hud.loseStats.textContent = reason === 'hull'
      ? `Hull failure after ${game.sol.toFixed(1)} sols — the rocks of the Drift are patient. ` +
        `${survey.found} of 12 worlds charted, ${ship.credits} credits earned.`
      : `Out of fuel, out of credits, out of luck after ${game.sol.toFixed(1)} sols. ` +
        `${survey.found} of 12 worlds charted. The Waystation never refuels on credit.`;
    playLose();
    showOverlay('lost');
  }
}

function doScan() {
  if (game.phase !== 'playing') return;
  const found = scan(ship, sector, survey, game.sol);
  if (found.length > 0) playScan();
  if (isSurveyComplete(sector)) endGame(true);
}

function doDock() {
  if (game.phase !== 'playing') return;
  const before = ship.credits;
  const report = dock(ship, sector, survey, game.sol);
  if (report) {
    if (ship.credits > before) playDock();
    hud.status.textContent = report;
  }
}

function doRescue() {
  if (game.phase !== 'playing' || ship.credits < 50) return;
  ship.credits -= 50;
  ship.fuel = 60;
  ship.vx = 0;
  ship.vy = 0;
  survey.log.unshift({
    sol: game.sol, text: 'Rescue tug answered — 50 cr, tanks at 60. Get to Halcyon.', kind: 'info',
  });
}

// ---- input ----
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};
window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) {
    ship.keys[KEYMAP[e.code]] = true;
    e.preventDefault();
    return;
  }
  if (e.code === 'KeyE') doScan();
  if (e.code === 'KeyF') doDock();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'Enter') {
    if (game.phase === 'title') startGame();
    else if (game.phase === 'won' || game.phase === 'lost') startGame();
  }
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) ship.keys[KEYMAP[e.code]] = false;
});
canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (game.phase !== 'playing') return;
  // Screen point -> world point, through the camera.
  const camX = Math.max(0, Math.min(WORLD_WIDTH - view.w, ship.x - view.w / 2));
  const camY = Math.max(0, Math.min(WORLD_HEIGHT - view.h, ship.y - view.h / 2));
  const wx = e.clientX + camX;
  const wy = e.clientY + camY;
  let best = null;
  let bestD = Infinity;
  for (const body of sector.bodies) {
    const d = distance(wx, wy, body.x, body.y);
    if (d < body.radius + 30 && d < bestD) {
      bestD = d;
      best = body;
    }
  }
  game.navTarget = best;
});
el('btn-start').addEventListener('click', startGame);
el('btn-again-win').addEventListener('click', startGame);
el('btn-again-lose').addEventListener('click', startGame);
hud.btnScan.addEventListener('click', doScan);
hud.btnDock.addEventListener('click', doDock);
hud.btnRescue.addEventListener('click', doRescue);

// ---- HUD ----
let lastLogLen = -1;
let lastStatus = '';
function updateHud() {
  hud.fuelBar.style.width = `${ship.fuel}%`;
  hud.fuelNum.textContent = Math.round(ship.fuel);
  hud.hullBar.style.width = `${ship.hull}%`;
  hud.hullNum.textContent = Math.round(ship.hull);
  hud.credits.textContent = ship.credits;
  hud.survey.textContent = `${surveyPercent(sector)}%`;
  hud.sol.textContent = game.sol.toFixed(1);

  const { body, gap } = nearestBody(ship, sector);
  if (body) {
    const dist = Math.round(gap);
    const state = body.scanned ? (body.visited ? 'charted · landed' : 'charted') : 'uncharted';
    const dockable = gap < 70 ? ' — press F to dock' : '';
    const hazard = body.hazard ? ` · ⚠ ${body.hazard}` : '';
    hud.nearest.textContent = `Nearest: ${body.name} (${state}, ${dist} km)${dockable}${hazard}`;
  } else {
    hud.nearest.textContent = 'Nearest: —';
  }
  hud.btnDock.disabled = !canDock(ship, sector);
  hud.btnScan.disabled = survey.scanCooldown > 0 || ship.fuel < 2;
  hud.btnRescue.hidden = !(ship.fuel < 15 && ship.credits >= 50 && game.phase === 'playing');

  if (survey.log.length !== lastLogLen) {
    lastLogLen = survey.log.length;
    hud.logList.innerHTML = survey.log.map((entry) => {
      const safe = entry.text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return `<li class="${entry.kind}"><span class="sol">SOL ${entry.sol.toFixed(1)}</span>${safe}</li>`;
    }).join('');
  }

  const status = `Starward: phase ${game.phase}, ${survey.found} of 12 worlds charted, ` +
    `${survey.visited} landed on, ${ship.credits} credits, fuel ${Math.round(ship.fuel)}, ` +
    `hull ${Math.round(ship.hull)}, sol ${game.sol.toFixed(1)}.`;
  if (status !== lastStatus) {
    lastStatus = status;
    hud.status.textContent = status;
  }
}

// ---- main loop ----
let last = performance.now();
let lastHull = ship.hull;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // A staged screenshot (?shot=) freezes the simulation so the frame the
  // browser captures is exactly the moment that was staged.
  const simDt = shot ? 0 : dt;
  game.time += simDt;

  if (game.phase === 'playing') {
    game.sol += simDt * 0.12; // about 8 seconds a sol
    stepShip(ship, simDt, { width: WORLD_WIDTH, height: WORLD_HEIGHT, rocks: sector.rocks });
    stepSurvey(survey, simDt);
    for (const rock of sector.rocks) {
      rock.x += rock.vx * simDt;
      rock.y += rock.vy * simDt;
      rock.rot += rock.spin * simDt;
      if (rock.x < 0) rock.x += WORLD_WIDTH;
      if (rock.x > WORLD_WIDTH) rock.x -= WORLD_WIDTH;
      if (rock.y < 0) rock.y += WORLD_HEIGHT;
      if (rock.y > WORLD_HEIGHT) rock.y -= WORLD_HEIGHT;
    }
    if (ship.hull < lastHull) playHit();
    lastHull = ship.hull;
    if (ship.hull <= 0) {
      endGame(false, 'hull');
    } else if (ship.fuel <= 0 && ship.credits < 50
      && Math.hypot(ship.vx, ship.vy) < 6) {
      endGame(false, 'fuel');
    }
  } else {
    // On the title and end screens the world still drifts, gently.
    for (const rock of sector.rocks) {
      rock.x += rock.vx * simDt * 0.3;
      rock.y += rock.vy * simDt * 0.3;
    }
  }

  render(ctx, view, game);
  updateHud();
  requestAnimationFrame(frame);
}

// A screenshot URL stages a real moment of play; anything else is the title.
if (shot) {
  stageShot(game, shot);
  if (game.phase === 'playing') showOverlay(null);
  else if (game.phase === 'won') {
    hud.winStats.textContent =
      `Surveyed ${game.winStats.found} of 12 worlds in ${game.winStats.sol.toFixed(1)} sols, ` +
      `landed on ${game.winStats.visited}, earned ${game.winStats.credits} credits.`;
    showOverlay('won');
  }
} else {
  showOverlay('title');
  survey.log.unshift({
    sol: game.sol,
    text: 'Survey launched from Halcyon Waystation. Chart all 12 worlds.',
    kind: 'info',
  });
}
updateHud();
requestAnimationFrame(frame);
