// Surveying: scanning, docking and the log of what was found. A scan answers
// with a ring and a log entry; docking collects a body's resource once. The
// log is the game's memory — everything found, in the order it was found.
import { distance } from './world.js';

export const SCAN_RANGE = 300;
export const SCAN_COST = 2; // fuel per scan
export const SCAN_CREDITS = 25;
export const DOCK_RANGE = 70; // gap past a body's edge

export function createSurvey() {
  return {
    log: [], // { time, text, kind } newest first, capped for display
    scanCooldown: 0,
    scanRing: null, // { x, y, r, max } drawn while it expands
    found: 0, // bodies scanned
    visited: 0, // bodies docked at
    collected: 0, // credits earned from docking
    floats: [], // floating "+25 cr" texts over the canvas
  };
}

export function surveyPercent(sector) {
  const done = sector.bodies.filter((b) => b.scanned).length;
  return Math.round((done / sector.bodies.length) * 100);
}

export function isSurveyComplete(sector) {
  return sector.bodies.every((b) => b.scanned);
}

function addLog(survey, text, kind, sol) {
  survey.log.unshift({ sol, text, kind: kind || 'info' });
  if (survey.log.length > 40) survey.log.length = 40;
}

function addFloat(survey, x, y, text, color) {
  survey.floats.push({ x, y, text, color: color || '#ffd76a', life: 1.6 });
}

// Scan: every unscanned body inside range is charted. Returns the bodies found.
export function scan(ship, sector, survey, sol) {
  if (survey.scanCooldown > 0) return [];
  if (ship.fuel < SCAN_COST) return [];
  ship.fuel = Math.max(0, ship.fuel - SCAN_COST);
  survey.scanCooldown = 1.2;
  survey.scanRing = { x: ship.x, y: ship.y, r: 20, max: SCAN_RANGE, hold: 2.0 };
  const found = [];
  for (const body of sector.bodies) {
    if (body.scanned) continue;
    if (distance(ship.x, ship.y, body.x, body.y) < SCAN_RANGE + body.radius) {
      body.scanned = true;
      survey.found++;
      ship.credits += SCAN_CREDITS;
      found.push(body);
      addLog(
        survey,
        `Charted ${body.name} — ${body.resource} detected. +${SCAN_CREDITS} cr.`,
        'scan',
        sol,
      );
      addFloat(survey, body.x, body.y - body.radius - 14, `+${SCAN_CREDITS} cr`, '#8fd8ff');
    }
  }
  if (found.length === 0) {
    addLog(survey, 'Scan complete — nothing new in range. The Drift keeps its secrets.', 'info', sol);
  }
  return found;
}

// Dock with a body: collect its resource once, or refuel at the station.
// Returns a short report line for the log, or null when nothing happens.
export function dock(ship, sector, survey, sol) {
  const body = sector.bodies.find(
    (b) => distance(ship.x, ship.y, b.x, b.y) < b.radius + DOCK_RANGE,
  );
  if (!body) return null;
  if (body.kind === 'station') {
    if (ship.fuel >= 99.5) return 'Tanks already full. Halcyon wishes you clear skies.';
    ship.fuel = 100;
    addLog(survey, 'Docked at Halcyon Waystation — tanks refilled, no charge.', 'dock', sol);
    return 'Refuelled at Halcyon Waystation.';
  }
  if (body.visited) {
    return `${body.name} already surveyed on the ground. Nothing left to take.`;
  }
  body.visited = true;
  survey.visited++;
  let gained = body.value;
  let note = '';
  if (body.kind === 'lava') {
    ship.hull = Math.max(0, ship.hull - 12);
    note = ' Heat shielding held, barely — hull -12.';
  }
  if (body.kind === 'ice') {
    ship.fuel = Math.min(100, ship.fuel + 35);
    note = ' Cut fuel ice on the way out — fuel +35.';
  }
  ship.credits += gained;
  survey.collected += gained;
  addLog(
    survey,
    `Landed on ${body.name} — collected ${body.resource} (+${gained} cr).${note}`,
    'dock',
    sol,
  );
  addFloat(survey, body.x, body.y - body.radius - 14, `+${gained} cr`, '#ffd76a');
  return `Collected ${body.resource} on ${body.name}.`;
}

// Per-frame upkeep: cooldowns, the expanding scan ring, floating texts.
export function stepSurvey(survey, dt) {
  if (survey.scanCooldown > 0) survey.scanCooldown -= dt;
  if (survey.scanRing) {
    const ring = survey.scanRing;
    if (ring.r < ring.max) {
      ring.r += dt * 420;
    } else if (ring.hold > 0) {
      // The ring lingers a moment at full reach, pulsing, before it fades.
      ring.hold -= dt;
    } else {
      survey.scanRing = null;
    }
  }
  for (const f of survey.floats) {
    f.y -= dt * 26;
    f.life -= dt;
  }
  survey.floats = survey.floats.filter((f) => f.life > 0);
}
