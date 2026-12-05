// The Vela Drift: one sector of space to chart. Twelve places worth reaching,
// each with a name, a kind, a resource and a story, placed by a seeded random
// stream so every seed draws the same map. Nothing here is copied from any
// other game: the names, the sector and the survey are this game's own.
import { makeRng } from './random.js';

export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2600;

// The twelve survey targets. `kind` drives how a body looks and what docking
// there does; `hazard` is the warning the log shows before you dock.
export const BODY_DEFS = [
  {
    id: 'halcyon', name: 'Halcyon Waystation', kind: 'station',
    blurb: 'Fuel depot and last friendly light in the Drift. Dock free, refuel free.',
    resource: 'Fuel', value: 0, hazard: null,
  },
  {
    id: 'aurelia', name: 'Aurelia Prime', kind: 'ocean',
    blurb: 'A blue marble under thin cloud. Deep water, old weather satellites, good salvage.',
    resource: 'Salvage', value: 90, hazard: null,
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'lava',
    blurb: 'A cracked ember of a world. Rich ore under the crust, and the crust bites back.',
    resource: 'Magma ore', value: 140, hazard: 'Heat: docking costs 12 hull.',
  },
  {
    id: 'frostmere', name: 'Frostmere', kind: 'ice',
    blurb: 'A frozen sea the colour of old glass. Cut ice here and refine it into fuel.',
    resource: 'Fuel ice', value: 120, hazard: null,
  },
  {
    id: 'verdant', name: 'Verdant', kind: 'jungle',
    blurb: 'Green from orbit, louder the closer you get. Spore samples fetch a fine price.',
    resource: 'Spore samples', value: 110, hazard: null,
  },
  {
    id: 'rust', name: 'Rust', kind: 'desert',
    blurb: 'A red desert of dunes and wrecked landers. The wrecks still hold parts.',
    resource: 'Lander parts', value: 80, hazard: null,
  },
  {
    id: 'glimmer', name: 'Glimmer', kind: 'gas',
    blurb: 'A banded giant with a ring of bright ice. Skim the rings for volatiles.',
    resource: 'Ring volatiles', value: 130, hazard: null,
  },
  {
    id: 'pale', name: 'Pale Moon', kind: 'moon',
    blurb: 'A grey moon pocked with craters. Something old was left here on purpose.',
    resource: 'Old cache', value: 150, hazard: null,
  },
  {
    id: 'belt', name: 'The Shattered Belt', kind: 'belt',
    blurb: 'A broken planet, still falling apart. Ore everywhere, and rocks that move.',
    resource: 'Belt ore', value: 100, hazard: 'Rocks: collisions cost 10 hull.',
  },
  {
    id: 'echo', name: 'Echo Anomaly', kind: 'anomaly',
    blurb: 'A signal that answers back a half-second late. Nobody knows what is saying it.',
    resource: 'Signal data', value: 160, hazard: null,
  },
  {
    id: 'tidepool', name: 'Tidepool', kind: 'water-moon',
    blurb: 'A small moon with a warm sea under its ice shell. Life, maybe. Samples, surely.',
    resource: 'Bio samples', value: 120, hazard: null,
  },
  {
    id: 'ember', name: 'Ember', kind: 'dead',
    blurb: 'A dead world with one lit window. The survey beacon there is still broadcasting.',
    resource: 'Lost beacon', value: 200, hazard: null,
  },
];

// Where each body sits and how big it is, drawn once per seed. Bodies are kept
// apart so the map reads at a glance, and the waystation sits near the start.
export function buildSector(seed) {
  const rng = makeRng(seed);
  const placed = [];
  const defs = BODY_DEFS.map((d) => ({ ...d }));
  const spots = [
    { x: 420, y: 480 }, // waystation, near the start
    { x: 950, y: 300 }, { x: 1650, y: 380 }, { x: 2450, y: 320 },
    { x: 3050, y: 620 }, { x: 3100, y: 1500 }, { x: 2500, y: 2050 },
    { x: 1650, y: 2250 }, { x: 900, y: 2100 }, { x: 380, y: 1300 },
    { x: 1350, y: 1150 }, { x: 2150, y: 1250 },
  ];
  const radii = {
    station: 46, ocean: 78, lava: 66, ice: 70, jungle: 74, desert: 68,
    gas: 120, moon: 44, belt: 150, anomaly: 40, 'water-moon': 52, dead: 60,
  };
  for (let i = 0; i < defs.length; i++) {
    const spot = spots[i];
    defs[i].x = spot.x + rng.range(-70, 70);
    defs[i].y = spot.y + rng.range(-70, 70);
    defs[i].radius = radii[defs[i].kind];
    defs[i].scanned = false;
    defs[i].visited = false;
    defs[i].collected = false;
    // Home base: the waystation is charted from the start — you launch from it.
    if (defs[i].kind === 'station') defs[i].scanned = true;
    // A few surface marks per body, for the renderer to draw as craters/bands.
    defs[i].marks = [];
    const marks = defs[i].kind === 'gas' ? 9 : 7;
    for (let m = 0; m < marks; m++) {
      defs[i].marks.push({
        a: rng.range(0, Math.PI * 2),
        d: rng.range(0.15, 0.8),
        r: rng.range(0.06, 0.2),
      });
    }
    placed.push(defs[i]);
  }

  // Drifting rocks: most of them in the belt, a few scattered as a hazard.
  const rocks = [];
  const belt = placed.find((b) => b.kind === 'belt');
  for (let i = 0; i < 26; i++) {
    const inBelt = i < 18;
    const cx = inBelt ? belt.x : rng.range(200, WORLD_WIDTH - 200);
    const cy = inBelt ? belt.y : rng.range(200, WORLD_HEIGHT - 200);
    rocks.push({
      x: cx + rng.range(-170, 170),
      y: cy + rng.range(-170, 170),
      r: rng.range(9, 22),
      vx: rng.range(-9, 9),
      vy: rng.range(-9, 9),
      spin: rng.range(-0.6, 0.6),
      rot: rng.range(0, Math.PI * 2),
    });
  }

  // Background stars, three depths for parallax.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 130; i++) {
      stars.push({
        x: rng.range(0, WORLD_WIDTH),
        y: rng.range(0, WORLD_HEIGHT),
        r: rng.range(0.6, 1.6 + layer * 0.5),
        layer,
        tw: rng.range(0, Math.PI * 2),
      });
    }
  }

  return { bodies: placed, rocks, stars, seed };
}

export function bodyById(sector, id) {
  return sector.bodies.find((b) => b.id === id);
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
