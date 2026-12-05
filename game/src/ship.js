// The survey ship SS Kestrel: thrust, drift and fuel. The ship has real
// inertia — thrust builds speed, and letting go means drifting on — so a
// route across the sector is a decision about fuel, not just a straight line.
import { bodyById, distance } from './world.js';

export const SHIP_START = { x: 420, y: 640 };

export function createShip() {
  return {
    x: SHIP_START.x,
    y: SHIP_START.y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // nose up
    fuel: 100,
    hull: 100,
    credits: 0,
    thrusting: false,
    // Keyboard state, set by main.js.
    keys: {},
  };
}

// One physics step. `dt` is seconds. Returns nothing; the ship is mutated.
export function stepShip(ship, dt, world) {
  const THRUST = 260; // acceleration while a thrust key is held
  const DRAG = 0.55; // gentle drag so the ship settles instead of drifting forever
  const MAX_SPEED = 420;
  const FUEL_BURN = 5.5; // fuel per second of thrust

  let ax = 0;
  let ay = 0;
  if (ship.keys.up) ay -= 1;
  if (ship.keys.down) ay += 1;
  if (ship.keys.left) ax -= 1;
  if (ship.keys.right) ax += 1;

  ship.thrusting = false;
  if ((ax !== 0 || ay !== 0) && ship.fuel > 0) {
    const len = Math.hypot(ax, ay);
    ax /= len;
    ay /= len;
    ship.vx += ax * THRUST * dt;
    ship.vy += ay * THRUST * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_BURN * dt);
    ship.thrusting = true;
    // The nose follows the direction of travel.
    const target = Math.atan2(ship.vy, ship.vx);
    let diff = target - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += diff * Math.min(1, dt * 8);
  }

  // Drag and the speed cap.
  const drag = Math.exp(-DRAG * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The sector has an edge: bounce softly off it rather than leaving the map.
  const M = 30;
  if (ship.x < M) { ship.x = M; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > world.width - M) { ship.x = world.width - M; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < M) { ship.y = M; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > world.height - M) { ship.y = world.height - M; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Rocks: a bump costs hull, pushes the ship away and slows the rock.
  for (const rock of world.rocks) {
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.r + 14 && d > 0.01) {
      const nx = (ship.x - rock.x) / d;
      const ny = (ship.y - rock.y) / d;
      ship.x = rock.x + nx * (rock.r + 15);
      ship.y = rock.y + ny * (rock.r + 15);
      const hit = Math.abs(ship.vx * nx + ship.vy * ny);
      ship.vx = nx * 130 + rock.vx;
      ship.vy = ny * 130 + rock.vy;
      if (hit > 40) {
        ship.hull = Math.max(0, ship.hull - 10);
        ship.lastHitAt = performance.now();
        ship.lastHit = true;
      }
    }
  }
}

// The nearest body, and whether the ship is close enough to dock with it.
export function nearestBody(ship, sector) {
  let best = null;
  let bestD = Infinity;
  for (const body of sector.bodies) {
    const d = distance(ship.x, ship.y, body.x, body.y) - body.radius;
    if (d < bestD) {
      bestD = d;
      best = body;
    }
  }
  return { body: best, gap: bestD };
}

export function canDock(ship, sector) {
  const { body, gap } = nearestBody(ship, sector);
  return body && gap < 70 ? body : null;
}

// Refuel at the waystation: free, and the only place fuel is free.
export function refuelAtStation(ship, sector) {
  const station = bodyById(sector, 'halcyon');
  if (!station) return false;
  if (distance(ship.x, ship.y, station.x, station.y) < station.radius + 70) {
    ship.fuel = 100;
    return true;
  }
  return false;
}
