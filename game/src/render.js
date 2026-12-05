// Rendering: everything the player sees of space — the nebula, the stars, the
// planets with their own colours and marks, the ship and its wake, the scan
// ring, and the minimap. All art is drawn in code; the game ships no images.
import { WORLD_WIDTH, WORLD_HEIGHT, distance } from './world.js';

// One colour set per kind of body: the surface, the lit edge and the details.
export const PALETTES = {
  station: { base: '#c8ccd4', dark: '#5d6673', light: '#f2f5f9', accent: '#ffb347' },
  ocean: { base: '#2e6fb0', dark: '#123a5e', light: '#7fc4e8', accent: '#eaf6ff' },
  lava: { base: '#c33d1e', dark: '#4d130a', light: '#ffb347', accent: '#ff7a3c' },
  ice: { base: '#bcd9e8', dark: '#5f8296', light: '#ffffff', accent: '#9fd8ef' },
  jungle: { base: '#3f8f4f', dark: '#173d22', light: '#9ed69a', accent: '#d8f7c0' },
  desert: { base: '#c07a3e', dark: '#6e3d16', light: '#f2c184', accent: '#ffe1ad' },
  gas: { base: '#d8a55c', dark: '#7a4d22', light: '#f7dd9e', accent: '#fff3c4' },
  moon: { base: '#9aa0a8', dark: '#4a4f55', light: '#e8ebee', accent: '#cfd4da' },
  belt: { base: '#8a6f4d', dark: '#4a3823', light: '#cbb28a', accent: '#e8d5ae' },
  anomaly: { base: '#8a5cf0', dark: '#2e1a5e', light: '#c9a8ff', accent: '#e6d6ff' },
  'water-moon': { base: '#5fa8a0', dark: '#234d48', light: '#b5e8e0', accent: '#e0fff8' },
  dead: { base: '#6e6258', dark: '#33291f', light: '#b8a894', accent: '#ffd76a' },
};

// A nebula painted once onto an offscreen canvas, then drawn under the world.
export function makeNebula(seed) {
  const w = 1600;
  const h = 1200;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, w, h);
  let s = seed * 9301 + 49297;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const clouds = [
    ['rgba(58, 84, 160, 0.20)', 0.22, 0.3],
    ['rgba(120, 62, 160, 0.16)', 0.7, 0.62],
    ['rgba(28, 120, 110, 0.13)', 0.45, 0.78],
    ['rgba(160, 90, 40, 0.10)', 0.85, 0.2],
  ];
  for (const [color, fx, fy] of clouds) {
    for (let i = 0; i < 26; i++) {
      const x = fx * w + (rnd() - 0.5) * 520;
      const y = fy * h + (rnd() - 0.5) * 380;
      const r = 60 + rnd() * 150;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  return cv;
}

function drawBody(ctx, body, time) {
  const p = PALETTES[body.kind] || PALETTES.moon;
  const { x, y } = body;
  const r = body.radius;

  // A body not yet scanned is a grey silhouette with a "?" — a reason to go.
  if (!body.scanned && body.kind !== 'station') {
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, '#3a4152');
    g.addColorStop(1, '#141824');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,170,190,0.5)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(200,210,230,0.85)';
    ctx.font = `bold ${Math.max(18, r * 0.5)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', x, y);
    return;
  }

  if (body.kind === 'gas') drawGasGiant(ctx, body, p, time);
  else if (body.kind === 'station') drawStation(ctx, body, p, time);
  else if (body.kind === 'anomaly') drawAnomaly(ctx, body, p, time);
  else if (body.kind === 'belt') drawBelt(ctx, body, p, time);
  else drawPlanet(ctx, body, p, time);

  // A scanned body wears its name once, here; a visited one wears a tick.
  // The waystation adds its refuel note, in amber.
  ctx.font = '600 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if (body.kind === 'station') {
    ctx.fillStyle = '#ffd76a';
    ctx.fillText('Halcyon Waystation — refuel', x, y + r + 8);
  } else {
    ctx.fillStyle = 'rgba(230,238,250,0.92)';
    ctx.fillText(body.name + (body.visited ? ' ✓' : ''), x, y + r + 8);
  }
}

function drawPlanet(ctx, body, p, time) {
  const { x, y } = body;
  const r = body.radius;
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, p.light);
  g.addColorStop(0.45, p.base);
  g.addColorStop(1, p.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // Surface marks: craters, ice caps, dark patches.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  for (const m of body.marks) {
    const mx = x + Math.cos(m.a) * m.d * r;
    const my = y + Math.sin(m.a) * m.d * r;
    ctx.fillStyle = body.kind === 'ice' || body.kind === 'water-moon'
      ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(mx, my, m.r * r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (body.kind === 'ocean' || body.kind === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.86, r * 0.5, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (body.kind === 'lava') {
    ctx.strokeStyle = 'rgba(255,190,80,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x, y, r * (0.3 + i * 0.2), time * 0.2 + i, time * 0.2 + i + 1.6);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawGasGiant(ctx, body, p, time) {
  const { x, y } = body;
  const r = body.radius;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const bands = ['#f7dd9e', '#d8a55c', '#f2c184', '#b97f3e', '#ffe9b0', '#c98f4a'];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    const by = y - r + (i * 2 * r) / bands.length;
    ctx.fillRect(x - r, by, r * 2, (2 * r) / bands.length + 1);
  }
  ctx.fillStyle = 'rgba(160,60,30,0.75)';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.3, y + r * 0.25, r * 0.22, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // The ring, drawn as a tilted ellipse behind and in front of the disc.
  ctx.strokeStyle = 'rgba(220,200,160,0.55)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.7, r * 0.42, -0.25, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,220,180,0.8)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.7, r * 0.42, -0.25, 0, Math.PI);
  ctx.stroke();
}

function drawStation(ctx, body, p, time) {
  const { x, y } = body;
  const r = body.radius;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 0.4) * 0.05);
  // Spinning ring with docking arms.
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = p.base;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = p.light;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  // Blinking beacon.
  const blink = 0.5 + 0.5 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(255,80,80,${0.4 + 0.6 * blink})`;
  ctx.beginPath();
  ctx.arc(0, -r * 0.72, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAnomaly(ctx, body, p, time) {
  const { x, y } = body;
  const r = body.radius;
  const pulse = 1 + 0.12 * Math.sin(time * 2.2);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8 * pulse);
  g.addColorStop(0, 'rgba(200,160,255,0.85)');
  g.addColorStop(0.5, 'rgba(138,92,240,0.35)');
  g.addColorStop(1, 'rgba(138,92,240,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.8 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.light;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x, y, r * (0.4 + i * 0.3) * pulse, time + i * 2, time + i * 2 + 4.2);
    ctx.stroke();
  }
}

function drawBelt(ctx, body, p, time) {
  const { x, y } = body;
  const r = body.radius;
  // The belt is a cloud, not a disc: a dotted ring of rocks around a core.
  ctx.strokeStyle = 'rgba(203,178,138,0.35)';
  ctx.setLineDash([2, 9]);
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.3);
  g.addColorStop(0, p.light);
  g.addColorStop(1, p.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

function drawShip(ctx, ship, time) {
  const { x, y, angle } = ship;
  ctx.save();
  ctx.translate(x, y);
  // Engine flame while thrusting.
  if (ship.thrusting) {
    const flick = 14 + Math.random() * 10;
    ctx.rotate(angle);
    const fg = ctx.createLinearGradient(-10, 0, -10 - flick - 12, 0);
    fg.addColorStop(0, 'rgba(255,200,90,0.95)');
    fg.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.lineTo(-10 - flick - 12, 0);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-angle);
  }
  ctx.rotate(angle + Math.PI / 2);
  // Hull: a long dart with a bright cockpit and side pods.
  ctx.fillStyle = '#dfe6ef';
  ctx.strokeStyle = '#8b98a8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(11, 10);
  ctx.lineTo(5, 7);
  ctx.lineTo(0, 11);
  ctx.lineTo(-5, 7);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#57c8ff';
  ctx.beginPath();
  ctx.ellipse(0, -6, 3.4, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // A red flash ring right after a rock hit.
  if (ship.lastHit && performance.now() - (ship.lastHitAt || 0) < 350) {
    ctx.strokeStyle = 'rgba(255,70,60,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRocks(ctx, rocks, cam) {
  ctx.fillStyle = '#8a7a63';
  ctx.strokeStyle = '#5d4f3c';
  ctx.lineWidth = 1;
  for (const rock of rocks) {
    if (rock.x < cam.x - 60 || rock.x > cam.x + cam.w + 60) continue;
    if (rock.y < cam.y - 60 || rock.y > cam.y + cam.h + 60) continue;
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rot);
    ctx.beginPath();
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = rock.r * (0.8 + 0.25 * Math.sin(i * 2.7 + rock.r));
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

// The whole frame: nebula, stars, bodies, rocks, ship, effects, minimap.
export function render(ctx, view, game) {
  const { ship, sector, survey, nebula, time, navTarget } = game;
  const W = view.w;
  const H = view.h;
  const camX = Math.max(0, Math.min(WORLD_WIDTH - W, ship.x - W / 2));
  const camY = Math.max(0, Math.min(WORLD_HEIGHT - H, ship.y - H / 2));
  const cam = { x: camX, y: camY, w: W, h: H };

  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(nebula, 0, 0, W, H);

  // Parallax starfield: farther layers move less with the camera.
  for (const star of sector.stars) {
    const par = 0.25 + star.layer * 0.25;
    const sx = (((star.x - camX * par) % W) + W) % W;
    const sy = (((star.y - camY * par) % H) + H) % H;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.5 + star.tw);
    ctx.fillStyle = `rgba(255,255,255,${(0.35 + star.layer * 0.2) * tw})`;
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(-camX, -camY);

  // The sector edge, faintly, so the map's bounds are visible.
  ctx.strokeStyle = 'rgba(120,150,200,0.25)';
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, WORLD_WIDTH - 40, WORLD_HEIGHT - 40);
  ctx.setLineDash([]);

  for (const body of sector.bodies) drawBody(ctx, body, time);
  drawRocks(ctx, sector.rocks, cam);

  // Nav target: a line from the ship to the clicked body, with its distance.
  if (navTarget) {
    ctx.strokeStyle = 'rgba(87,200,255,0.7)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(navTarget.x, navTarget.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const d = Math.round(distance(ship.x, ship.y, navTarget.x, navTarget.y));
    ctx.font = '600 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#57c8ff';
    ctx.fillText(`${navTarget.name} — ${d} km`, (ship.x + navTarget.x) / 2, (ship.y + navTarget.y) / 2 - 10);
  }

  // The expanding scan ring: bright while it grows, then a faint pulse at
  // full reach while it holds.
  if (survey.scanRing) {
    const ring = survey.scanRing;
    const expanding = ring.r < ring.max;
    const alpha = expanding
      ? 0.9 - (ring.r / ring.max) * 0.45
      : 0.3 + 0.15 * Math.sin(time * 5);
    ctx.strokeStyle = `rgba(87,200,255,${alpha})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(87,200,255,${alpha * 0.4})`;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawShip(ctx, ship, time);

  // Floating "+25 cr" texts.
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  for (const f of survey.floats) {
    ctx.fillStyle = f.color;
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawMinimap(ctx, view, game, cam);
}

// Bottom-right minimap: the whole sector, bodies as dots, the ship as a dart.
function drawMinimap(ctx, view, game, cam) {
  const { ship, sector } = game;
  const mw = 190;
  const mh = Math.round((mw * WORLD_HEIGHT) / WORLD_WIDTH);
  const mx = view.w - mw - 16;
  const my = view.h - mh - 16;
  const sx = mw / WORLD_WIDTH;
  const sy = mh / WORLD_HEIGHT;
  ctx.fillStyle = 'rgba(5,10,20,0.72)';
  ctx.strokeStyle = 'rgba(140,170,210,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 6);
  ctx.fill();
  ctx.stroke();
  for (const body of sector.bodies) {
    ctx.fillStyle = body.scanned ? (PALETTES[body.kind] || PALETTES.moon).light : '#5a6478';
    ctx.beginPath();
    ctx.arc(mx + body.x * sx, my + body.y * sy, body.kind === 'gas' ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // The camera's current view, as a faint rectangle.
  ctx.strokeStyle = 'rgba(87,200,255,0.5)';
  ctx.strokeRect(mx + cam.x * sx, my + cam.y * sy, cam.w * sx, cam.h * sy);
  // The ship.
  ctx.save();
  ctx.translate(mx + ship.x * sx, my + ship.y * sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4, 5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = '600 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(200,215,235,0.85)';
  ctx.fillText('SECTOR MAP', mx + 4, my + 12);
}
