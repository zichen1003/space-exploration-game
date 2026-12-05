// Screenshot staging: puts a real game into a chosen moment, using the same
// functions a player uses (scan, dock, move), so each screenshot is a render
// of the game's own code, not a mock-up. `?shot=` picks the moment;
// `?seed=` picks the sector. Nothing here runs during normal play.
import { scan, dock, surveyPercent } from './survey.js';
import { bodyById, distance } from './world.js';

function teleport(ship, x, y) {
  ship.x = x;
  ship.y = y;
  ship.vx = 0;
  ship.vy = 0;
}

function scanNear(game, body) {
  const { ship, sector, survey } = game;
  teleport(ship, body.x, body.y - body.radius - 120);
  survey.scanCooldown = 0;
  scan(ship, sector, survey, game.sol);
}

function dockAt(game, body) {
  const { ship, sector, survey } = game;
  teleport(ship, body.x, body.y - body.radius - 30);
  dock(ship, sector, survey, game.sol);
}

// The cover: mid-survey, the ship beside the ringed giant Glimmer with a scan
// ring still expanding, five worlds charted and the log full of finds.
function stageSurvey(game) {
  const { ship, sector, survey } = game;
  game.sol = 14.6;
  const order = ['aurelia', 'cinder', 'frostmere', 'verdant', 'rust', 'glimmer'];
  for (const id of order) scanNear(game, bodyById(sector, id));
  dockAt(game, bodyById(sector, 'verdant'));
  const glimmer = bodyById(sector, 'glimmer');
  // The ship sits right of the ringed giant, so the planet fills the middle
  // of the frame and the log panel on the right stays clear of it.
  teleport(ship, glimmer.x + glimmer.radius + 210, glimmer.y - 30);
  ship.angle = Math.atan2(glimmer.y - ship.y, glimmer.x - ship.x);
  ship.fuel = 62;
  survey.scanRing = { x: ship.x, y: ship.y, r: 170, max: 300, hold: 2.0 };
  game.navTarget = glimmer;
  game.phase = 'playing';
}

// A quiet approach: the ship coasting toward Aurelia Prime with a course set
// for the gas giant, two worlds charted, the log just started.
function stageApproach(game) {
  const { ship, sector, survey } = game;
  game.sol = 6.2;
  for (const id of ['aurelia', 'pale']) scanNear(game, bodyById(sector, id));
  const aurelia = bodyById(sector, 'aurelia');
  // The ship sits right of Aurelia, so the blue world fills the left of the
  // frame and the log panel on the right stays clear of it.
  teleport(ship, aurelia.x + aurelia.radius + 280, aurelia.y + 60);
  ship.vx = -60;
  ship.vy = -14;
  ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.fuel = 81;
  game.navTarget = bodyById(sector, 'glimmer');
  game.phase = 'playing';
}

// The end of a good run: every world charted, the victory screen up.
function stageComplete(game) {
  const { ship, sector, survey } = game;
  game.sol = 38.4;
  for (const body of sector.bodies) {
    survey.scanCooldown = 0;
    scanNear(game, body);
  }
  dockAt(game, bodyById(sector, 'ember'));
  ship.fuel = 41;
  const station = bodyById(sector, 'halcyon');
  teleport(ship, station.x + 140, station.y + 90);
  ship.angle = -Math.PI / 2;
  game.phase = 'won';
  game.winStats = {
    sol: game.sol,
    credits: ship.credits,
    found: survey.found,
    visited: survey.visited,
    percent: surveyPercent(sector),
  };
}

export function stageShot(game, name) {
  if (name === 'survey') stageSurvey(game);
  else if (name === 'approach') stageApproach(game);
  else if (name === 'complete') stageComplete(game);
  else game.phase = 'title'; // 'title' and anything unknown: the title screen
}
