import type { FactionId, UnitDef } from '../data/types';
import { paintNewOrCommandShip } from './newShipSprites';

export interface SpriteEntry {
  canvas: HTMLCanvasElement;
  logicalW: number;
  logicalH: number;
  scale: number;
}

const spriteCache = new Map<string, SpriteEntry>();

/** Crisp symmetrical angular polygon with optional chamfered segments (never blobby!) */
function traceSymAngular(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const [px, py] = pts[i];
    if (py === 0 && (i === 0 || i === pts.length - 1)) continue;
    ctx.lineTo(px, -py);
  }
  ctx.closePath();
}

/** Draw subtle horizontal metallic hull brushing + directional lighting sheen */
function applyMetallicShade(ctx: CanvasRenderingContext2D, L: number, W: number, p: Palette): void {
  ctx.save();
  ctx.clip();
  // Diagonal key-light specular streak
  const sheen = ctx.createLinearGradient(L * 0.4, -W * 1.1, -L * 0.4, W * 1.1);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(0.55, 'rgba(0,0,0,0.08)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.36)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-L * 1.2, -W * 1.2, L * 2.4, W * 2.4);

  // Subtle bulkhead rib seams along length
  ctx.strokeStyle = p.seam;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 0.65;
  const step = Math.max(8, L * 0.22);
  ctx.beginPath();
  for (let x = -L * 0.85; x < L * 0.9; x += step) {
    ctx.moveTo(x, -W * 1.1);
    ctx.lineTo(x, W * 1.1);
  }
  ctx.stroke();

  // Centerline shadow ridge (creates strong 3D hull bevel!)
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(-L, 0, L * 2, W * 1.1);
  ctx.restore();
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: [number, number, number, number][],
  color: string,
  lw = 0.75,
  sym = true
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of lines) {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    if (sym && (y1 !== 0 || y2 !== 0)) {
      ctx.moveTo(x1, -y1);
      ctx.lineTo(x2, -y2);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawDeckTurretDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  p: Palette,
  sym = true
): void {
  const drawOne = (yy: number) => {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(x + 0.6, yy + 0.9, r + 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.hullDark;
    ctx.beginPath();
    ctx.arc(x, yy, r + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.hullLight;
    ctx.beginPath();
    ctx.arc(x, yy, r * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.trim;
    ctx.fillRect(x, yy - r * 0.28, r * 1.4, r * 0.22);
    ctx.fillRect(x, yy + r * 0.08, r * 1.4, r * 0.22);
    ctx.restore();
  };
  drawOne(y);
  if (sym && y !== 0) drawOne(-y);
}

function drawWindowStrip(
  ctx: CanvasRenderingContext2D,
  spots: [number, number, number, number][],
  color: string,
  sym = true
): void {
  ctx.save();
  ctx.fillStyle = color;
  for (const [x, y, w, h] of spots) {
    ctx.globalAlpha = 0.22;
    ctx.fillRect(x - w / 2 - 0.8, y - h / 2 - 0.8, w + 1.6, h + 1.6);
    ctx.globalAlpha = 0.95;
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    if (sym && y !== 0) {
      ctx.globalAlpha = 0.22;
      ctx.fillRect(x - w / 2 - 0.8, -y - h / 2 - 0.8, w + 1.6, h + 1.6);
      ctx.globalAlpha = 0.95;
      ctx.fillRect(x - w / 2, -y - h / 2, w, h);
    }
  }
  ctx.restore();
}

function drawThrusters(
  ctx: CanvasRenderingContext2D,
  nozzles: [number, number, number][],
  glowColor: string,
  housingColor: string
): void {
  ctx.save();
  for (const [x, y, r] of nozzles) {
    const drawOne = (yy: number) => {
      // Shrouded exhaust bell
      ctx.fillStyle = housingColor;
      ctx.beginPath();
      ctx.moveTo(x + r * 1.1, yy - r * 0.72);
      ctx.lineTo(x - r * 0.1, yy - r * 0.95);
      ctx.lineTo(x - r * 0.1, yy + r * 0.95);
      ctx.lineTo(x + r * 1.1, yy + r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Inner nozzle glow plume
      const g = ctx.createRadialGradient(x - r * 0.25, yy, r * 0.05, x - r * 0.1, yy, r * 1.25);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.32, glowColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x - r * 0.22, yy, r * 1.18, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawOne(y);
    if (y !== 0) drawOne(-y);
  }
  ctx.restore();
}

function drawHangarBay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  w: number,
  accent: string,
  sym = true
): void {
  const drawOne = (yy: number) => {
    ctx.save();
    ctx.fillStyle = '#060a10';
    ctx.fillRect(x - len / 2, yy - w / 2, len, w);
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x - len / 2, yy - w / 2, len, w);

    // Subtle interior deck ribs
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let rx = x - len * 0.35; rx < x + len * 0.4; rx += Math.max(4, len * 0.18)) {
      ctx.moveTo(rx, yy - w * 0.45);
      ctx.lineTo(rx, yy + w * 0.45);
    }
    ctx.stroke();

    // Guide rails
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(x - len * 0.46, yy - w * 0.32);
    ctx.lineTo(x + len * 0.46, yy - w * 0.32);
    ctx.moveTo(x - len * 0.46, yy + w * 0.32);
    ctx.lineTo(x + len * 0.46, yy + w * 0.32);
    ctx.stroke();

    // Launch runway dashes
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([2, 2.4]);
    ctx.beginPath();
    ctx.moveTo(x - len * 0.42, yy);
    ctx.lineTo(x + len * 0.42, yy);
    ctx.stroke();
    ctx.restore();
  };
  drawOne(y);
  if (sym && y !== 0) drawOne(-y);
}

interface Palette {
  hullLight: string;
  hullMid: string;
  hullDark: string;
  plateLight: string;
  plateDark: string;
  trim: string;
  accent: string;
  window: string;
  engine: string;
  rim: string;
  seam: string;
  bridgeGlass: string;
}

function getPalette(faction: FactionId): Palette {
  if (faction === 'thanaric') {
    return {
      hullLight: '#6b7280',
      hullMid: '#3a404a',
      hullDark: '#1b1f27',
      plateLight: '#8a2c25',
      plateDark: '#471512',
      trim: '#d6a84c',
      accent: '#ff8a33',
      window: '#ffd485',
      engine: '#ff7a24',
      rim: 'rgba(255, 226, 180, 0.36)',
      seam: 'rgba(7, 9, 13, 0.72)',
      bridgeGlass: '#ffb861',
    };
  }
  if (faction === 'xyntaria') {
    return {
      hullLight: '#3d7a56',
      hullMid: '#214d36',
      hullDark: '#0f281b',
      plateLight: '#166534',
      plateDark: '#0b3b20',
      trim: '#34d399',
      accent: '#4ade80',
      window: '#bbf7d0',
      engine: '#4ade80',
      rim: 'rgba(167, 243, 208, 0.42)',
      seam: 'rgba(5, 18, 11, 0.76)',
      bridgeGlass: '#6ee7b7',
    };
  }
  if (faction === 'dronos') {
    return {
      hullLight: '#6b737d',
      hullMid: '#4f565e',
      hullDark: '#272c33',
      plateLight: '#ea6c24',
      plateDark: '#9a3412',
      trim: '#ea6c24',
      accent: '#fb923c',
      window: '#fed7aa',
      engine: '#ff8c2b',
      rim: 'rgba(253, 186, 116, 0.36)',
      seam: 'rgba(14, 16, 19, 0.82)',
      bridgeGlass: '#ff923b',
    };
  }
  return {
    hullLight: '#eef3f8',
    hullMid: '#bac8d8',
    hullDark: '#64748b',
    plateLight: '#364457',
    plateDark: '#1d2633',
    trim: '#38bdf8',
    accent: '#7dd3fc',
    window: '#bae6fd',
    engine: '#53afff',
    rim: 'rgba(255, 255, 255, 0.72)',
    seam: 'rgba(18, 28, 42, 0.55)',
    bridgeGlass: '#38bdf8',
  };
}

function makeHullGrad(ctx: CanvasRenderingContext2D, hw: number, p: Palette): CanvasGradient {
  const g = ctx.createLinearGradient(0, -hw, 0, hw);
  g.addColorStop(0, p.hullLight);
  g.addColorStop(0.48, p.hullMid);
  g.addColorStop(1, p.hullDark);
  return g;
}

function makePlateGrad(ctx: CanvasRenderingContext2D, hw: number, p: Palette): CanvasGradient {
  const g = ctx.createLinearGradient(0, -hw, 0, hw);
  g.addColorStop(0, p.plateLight);
  g.addColorStop(1, p.plateDark);
  return g;
}

function drawBridgeTower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  w: number,
  p: Palette
): void {
  ctx.save();
  // Grounded drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(x - len / 2 + 1.5, y - w / 2 + 2.2, len, w);

  // Lower command block (chamfered)
  ctx.beginPath();
  ctx.moveTo(x + len * 0.5, y - w * 0.32);
  ctx.lineTo(x + len * 0.5, y + w * 0.32);
  ctx.lineTo(x + len * 0.25, y + w * 0.5);
  ctx.lineTo(x - len * 0.5, y + w * 0.5);
  ctx.lineTo(x - len * 0.5, y - w * 0.5);
  ctx.lineTo(x + len * 0.25, y - w * 0.5);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y - w / 2, x, y + w / 2);
  g.addColorStop(0, p.hullLight);
  g.addColorStop(1, p.hullDark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = p.seam;
  ctx.lineWidth = 0.75;
  ctx.stroke();

  // Upper citadel tier
  ctx.fillStyle = p.plateLight;
  ctx.fillRect(x - len * 0.34, y - w * 0.3, len * 0.64, w * 0.6);
  ctx.strokeStyle = p.seam;
  ctx.lineWidth = 0.6;
  ctx.strokeRect(x - len * 0.34, y - w * 0.3, len * 0.64, w * 0.6);

  // Command viewport slit
  ctx.fillStyle = p.bridgeGlass;
  ctx.fillRect(x + len * 0.18, y - w * 0.24, Math.max(1.4, len * 0.14), w * 0.48);

  // Sensor mast / comms spine
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(x - len * 0.15, y);
  ctx.lineTo(x - len * 0.55, y);
  ctx.stroke();
  ctx.restore();
}

function strokeCrispEdge(ctx: CanvasRenderingContext2D, p: Palette, lw = 0.85): void {
  ctx.strokeStyle = p.seam;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function paintUnit(ctx: CanvasRenderingContext2D, def: UnitDef): void {
  const L = def.length / 2;
  const W = def.width / 2;
  const p = getPalette(def.faction);
  const k = def.spriteKey;

  ctx.lineJoin = 'miter';
  ctx.miterLimit = 3;
  ctx.lineCap = 'square';

  // === BASES & ORBITAL STATIONS ===
  if (k === 'thanaric_base') {
    const grad = makeHullGrad(ctx, W, p);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(14, -22);
      ctx.lineTo(L * 0.86, -15);
      ctx.lineTo(L * 0.96, 0);
      ctx.lineTo(L * 0.86, 15);
      ctx.lineTo(14, 22);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      applyMetallicShade(ctx, L, 22, p);
      strokeCrispEdge(ctx, p, 1.1);
      ctx.fillStyle = makePlateGrad(ctx, 18, p);
      ctx.fillRect(28, -11, L * 0.46, 22);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(28, -11, L * 0.46, 22);
      drawHangarBay(ctx, L * 0.7, 0, 16, 13, p.accent, false);
      drawDeckTurretDot(ctx, L * 0.56, 0, 3.2, p, false);
      drawWindowStrip(ctx, [[38, 7, 4, 1.5], [50, 7, 4, 1.5], [62, 7, 3, 1.5]], p.window);
      ctx.restore();
    }
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const rx = Math.cos(a) * L * 0.6;
      const ry = Math.sin(a) * L * 0.6;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1119';
    ctx.fill();
    ctx.strokeStyle = p.plateLight;
    ctx.lineWidth = 5;
    ctx.stroke();
    const cg = ctx.createRadialGradient(-4, -4, 2, 0, 0, L * 0.19);
    cg.addColorStop(0, '#ffd478');
    cg.addColorStop(0.5, '#b6432b');
    cg.addColorStop(1, '#261816');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.17, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (k === 'vanati_base') {
    const grad = makeHullGrad(ctx, W, p);
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.arc(0, 0, L * 0.84, -0.78, 0.78);
      ctx.arc(0, 0, L * 0.62, 0.78, -0.78, true);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      strokeCrispEdge(ctx, p, 1.0);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, L * 0.73, -0.68, 0.68);
      ctx.stroke();
      ctx.fillStyle = p.plateLight;
      ctx.fillRect(L * 0.24, -10, L * 0.42, 20);
      drawHangarBay(ctx, L * 0.46, 0, 26, 11, p.accent, false);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const rg = ctx.createRadialGradient(-3, -3, 2, 0, 0, L * 0.2);
    rg.addColorStop(0, '#e0f7ff');
    rg.addColorStop(0.5, '#38bdf8');
    rg.addColorStop(1, '#0b1e30');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.19, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (k === 'xyntaria_base') {
    const grad = makeHullGrad(ctx, W, p);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(16, -20);
      ctx.lineTo(L * 0.88, -14);
      ctx.lineTo(L * 0.96, 0);
      ctx.lineTo(L * 0.88, 14);
      ctx.lineTo(16, 20);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      applyMetallicShade(ctx, L, 20, p);
      strokeCrispEdge(ctx, p, 1.0);
      drawHangarBay(ctx, L * 0.66, 0, 18, 12, p.accent, false);
      drawDeckTurretDot(ctx, L * 0.46, 0, 3.0, p, false);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = p.hullDark;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const xg = ctx.createRadialGradient(-3, -3, 2, 0, 0, L * 0.2);
    xg.addColorStop(0, '#d1fae5');
    xg.addColorStop(0.5, '#34d399');
    xg.addColorStop(1, '#064e3b');
    ctx.fillStyle = xg;
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.18, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (k === 'dronos_base') {
    const grad = makeHullGrad(ctx, W, p);
    // Asymmetrical industrial foundry ring with welded barge docks
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5 + 0.18);
      const ext = i % 2 === 0 ? 0.94 : 0.76;
      ctx.fillStyle = grad;
      ctx.fillRect(14, -13, L * ext - 14, 26);
      ctx.strokeStyle = p.seam;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(14, -13, L * ext - 14, 26);
      ctx.fillStyle = p.trim;
      ctx.fillRect(L * (ext - 0.18), -13, 8, 26);
      drawDeckTurretDot(ctx, L * 0.48, 0, 3.2, p, false);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.62, 0, Math.PI * 2);
    ctx.strokeStyle = p.hullDark;
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = p.hullDark;
    ctx.fillRect(-L * 0.34, -L * 0.28, L * 0.68, L * 0.56);
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-L * 0.34, -L * 0.28, L * 0.68, L * 0.56);
    const dg = ctx.createRadialGradient(0, 0, 2, 0, 0, L * 0.18);
    dg.addColorStop(0, '#fff7ed');
    dg.addColorStop(0.5, '#ea6c24');
    dg.addColorStop(1, '#431407');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.16, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (
    k === 'defense_station_thanaric' ||
    k === 'defense_station_vanati' ||
    k === 'defense_station_xyntaria' ||
    k === 'defense_station_dronos'
  ) {
    const grad = makeHullGrad(ctx, W, p);
    const arms = k === 'defense_station_thanaric' ? 4 : k === 'defense_station_dronos' ? 5 : 6;
    for (let i = 0; i < arms; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / arms);
      ctx.beginPath();
      ctx.moveTo(8, -8);
      ctx.lineTo(L * 0.86, -5);
      ctx.lineTo(L * 0.96, 0);
      ctx.lineTo(L * 0.86, 5);
      ctx.lineTo(8, 8);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      strokeCrispEdge(ctx, p, 0.8);
      ctx.fillStyle = p.trim;
      ctx.fillRect(L * 0.54, -2, 8, 4);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.19, 0, Math.PI * 2);
    ctx.fillStyle = p.engine;
    ctx.fill();
    return;
  }

  if (def.faction === 'dronos' && k !== 'dronos_command_ship') {
    const grad = makeHullGrad(ctx, W, p);
    // Asymmetrical industrial hull generator for all 30 Dronos combat vessels
    if (k === 'car_28_forge') {
      drawThrusters(ctx, [[-L * 0.90, -W * 0.32, 3.8], [-L * 0.90, W * 0.18, 4.2]], p.engine, p.hullDark);
      ctx.fillStyle = grad;
      ctx.fillRect(-L * 0.88, -W * 0.62, L * 1.78, W * 1.24);
      ctx.fillStyle = '#23272c';
      ctx.fillRect(-L * 0.84, -W * 0.44, L * 1.66, W * 0.68);
      ctx.fillStyle = p.trim;
      ctx.fillRect(-L * 0.84, -W * 0.46, L * 1.66, 3);
      ctx.fillRect(-L * 0.84, W * 0.22, L * 1.66, 3);
      for (let x = -L * 0.68; x < L * 0.68; x += 12) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(x, -W * 0.12, 6, 2);
      }
      // Offset starboard foundry island
      ctx.fillStyle = p.hullDark;
      ctx.fillRect(-L * 0.32, W * 0.28, L * 0.56, W * 0.32);
      ctx.strokeStyle = p.trim;
      ctx.strokeRect(-L * 0.32, W * 0.28, L * 0.56, W * 0.32);
      return;
    }
    const thCount = def.isStarfighter ? 1 : def.shipClass === 'capital' ? 4 : def.shipClass === 'cruiser' ? 3 : 2;
    const ths: [number, number, number][] = [];
    for (let i = 0; i < thCount; i++) {
      const f = thCount === 1 ? 0 : (i / (thCount - 1)) * 1.1 - 0.55;
      ths.push([-L * 0.86, W * f * 0.72, def.isStarfighter ? 2.0 : 3.2]);
    }
    drawThrusters(ctx, ths, p.engine, p.hullDark);
    ctx.beginPath();
    ctx.moveTo(L * 0.94, -W * 0.38);
    ctx.lineTo(L * 0.96, W * 0.16);
    ctx.lineTo(L * 0.46, W * 0.48);
    ctx.lineTo(L * 0.28, W * 0.84);
    ctx.lineTo(-L * 0.84, W * 0.74);
    ctx.lineTo(-L * 0.92, -W * 0.52);
    ctx.lineTo(-L * 0.22, -W * 0.68);
    ctx.lineTo(L * 0.40, -W * 0.50);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    // Hazard safety-orange industrial collar bands
    ctx.fillStyle = p.trim;
    ctx.fillRect(L * 0.28, -W * 0.44, L * 0.22, W * 0.64);
    ctx.fillRect(-L * 0.58, -W * 0.48, L * 0.16, W * 1.12);
    if (!def.isStarfighter) {
      drawDeckTurretDot(ctx, L * 0.10, -W * 0.14, 2.8, p, false);
      drawWindowStrip(ctx, [[-L * 0.14, W * 0.34, 8, 1.4]], p.window, false);
    }
    return;
  }

  // === THANARIC IMPERIAL NAVY (original brutalist ironclad hulls — bulky, armored, imposing) ===
  if (k === 'mars') {
    // Broad armored spear-wedge destroyer with heavy cheek bastions & stepped citadel decks
    drawThrusters(ctx, [[-L * 0.9, 0, 6.2], [-L * 0.86, W * 0.44, 4.8], [-L * 0.82, W * 0.76, 3.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.99, 0],
      [L * 0.74, W * 0.2],
      [L * 0.34, W * 0.44],
      [-L * 0.08, W * 0.76],
      [-L * 0.56, W * 0.98],
      [-L * 0.86, W * 0.82],
      [-L * 0.92, W * 0.48],
      [-L * 0.86, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);

    traceSymAngular(ctx, [
      [L * 0.62, W * 0.12],
      [L * 0.18, W * 0.38],
      [-L * 0.48, W * 0.8],
      [-L * 0.72, W * 0.6],
      [-L * 0.6, W * 0.2],
    ]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.8);

    traceSymAngular(ctx, [
      [L * 0.9, 0],
      [L * 0.48, W * 0.16],
      [-L * 0.66, W * 0.26],
      [-L * 0.8, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W * 0.38, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    drawHangarBay(ctx, -L * 0.28, W * 0.68, 17, 5.2, p.accent);
    drawLines(ctx, [[L * 0.84, W * 0.05, L * 0.4, W * 0.14]], p.trim, 0.9);
    drawBridgeTower(ctx, -L * 0.42, 0, 21, 12.5, p);
    drawDeckTurretDot(ctx, L * 0.48, 0, 3.0, p, false);
    drawDeckTurretDot(ctx, L * 0.02, W * 0.4, 2.4, p, true);
    drawWindowStrip(ctx, [[L * 0.34, W * 0.2, 2.4, 1.1], [-L * 0.24, W * 0.46, 2.8, 1.1], [-L * 0.54, W * 0.32, 2.8, 1.1]], p.window);
    return;
  }

  if (k === 'imperator') {
    // Towering split-jaw siege cathedral dreadnought framing recessed golden Supercannon trench
    drawThrusters(ctx, [[-L * 0.93, 0, 8.2], [-L * 0.88, W * 0.38, 6.4], [-L * 0.82, W * 0.7, 5.2]], p.engine, p.hullDark);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.99, s * W * 0.14);
      ctx.lineTo(L * 0.96, s * W * 0.38);
      ctx.lineTo(L * 0.42, s * W * 0.7);
      ctx.lineTo(L * 0.08, s * W * 0.99);
      ctx.lineTo(-L * 0.68, s * W * 0.98);
      ctx.lineTo(-L * 0.92, s * W * 0.6);
      ctx.lineTo(-L * 0.86, s * W * 0.12);
      ctx.lineTo(-L * 0.04, s * W * 0.12);
      ctx.closePath();
      ctx.fillStyle = makeHullGrad(ctx, W, p);
      ctx.fill();
      strokeCrispEdge(ctx, p, 1.1);

      ctx.beginPath();
      ctx.moveTo(L * 0.86, s * W * 0.2);
      ctx.lineTo(L * 0.38, s * W * 0.54);
      ctx.lineTo(-L * 0.58, s * W * 0.76);
      ctx.lineTo(-L * 0.68, s * W * 0.24);
      ctx.lineTo(L * 0.08, s * W * 0.19);
      ctx.closePath();
      ctx.fillStyle = makePlateGrad(ctx, W, p);
      ctx.fill();
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
    ctx.fillStyle = p.hullDark;
    ctx.fillRect(-L * 0.88, -W * 0.36, L * 0.92, W * 0.72);
    ctx.fillStyle = '#070a10';
    ctx.fillRect(-L * 0.04, -W * 0.13, L * 0.96, W * 0.26);
    const sg = ctx.createLinearGradient(0, 0, L * 0.96, 0);
    sg.addColorStop(0, '#d97706');
    sg.addColorStop(0.6, '#fbbf24');
    sg.addColorStop(1, '#fef9c3');
    ctx.fillStyle = sg;
    ctx.fillRect(L * 0.04, -W * 0.06, L * 0.88, W * 0.12);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = p.hullLight;
      ctx.fillRect(L * 0.14 + i * L * 0.2, -W * 0.17, L * 0.05, W * 0.34);
    }
    drawBridgeTower(ctx, -L * 0.44, 0, 28, 16, p);
    drawWindowStrip(ctx, [[L * 0.44, W * 0.36, 3.2, 1.2], [-L * 0.2, W * 0.6, 3.6, 1.2]], p.window);
    return;
  }

  if (k === 'xeraphen') {
    // Heavy armored T-prow siege battlecruiser: thick flared Solar Prism bow fused to broad swept shoulder hull
    drawThrusters(ctx, [[-L * 0.92, W * 0.68, 5.6], [-L * 0.88, W * 0.3, 4.8], [-L * 0.86, 0, 6.0]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.26],
      [L * 0.82, W * 0.72],
      [L * 0.38, W * 0.76],
      [L * 0.14, W * 0.54],
      [-L * 0.18, W * 0.98],
      [-L * 0.76, W * 0.94],
      [-L * 0.92, W * 0.56],
      [-L * 0.88, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);

    traceSymAngular(ctx, [
      [L * 0.86, W * 0.24],
      [L * 0.68, W * 0.6],
      [L * 0.34, W * 0.58],
      [L * 0.2, W * 0.22],
    ]);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.65, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Heavy armored aft engine shoulder plates
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.45, p);
      ctx.fillRect(-L * 0.78, s > 0 ? W * 0.48 : -W * 0.88, L * 0.54, W * 0.4);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.7;
      ctx.strokeRect(-L * 0.78, s > 0 ? W * 0.48 : -W * 0.88, L * 0.54, W * 0.4);
    }

    // Glowing Solar Prism lance resonator core
    ctx.fillStyle = '#080c13';
    ctx.fillRect(L * 0.24, -W * 0.12, L * 0.72, W * 0.24);
    ctx.fillStyle = '#ffbe3d';
    ctx.fillRect(L * 0.3, -W * 0.06, L * 0.62, W * 0.12);
    drawBridgeTower(ctx, -L * 0.36, 0, 22, 13, p);
    return;
  }

  if (k === 'aurelius') {
    // Bulky triple-deck armored battlecarrier: solid wide slab with twin recessed flight-deck lanes & prow ram
    drawThrusters(ctx, [[-L * 0.92, W * 0.22, 6.0], [-L * 0.88, W * 0.66, 5.0]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.28],
      [L * 0.74, W * 0.72],
      [L * 0.52, W * 0.98],
      [-L * 0.78, W * 0.98],
      [-L * 0.92, W * 0.72],
      [-L * 0.9, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.1);

    // Dual recessed launch flight decks flanking central crimson citadel spine
    for (const s of [-1, 1]) {
      drawHangarBay(ctx, -L * 0.04, s * W * 0.62, L * 1.24, W * 0.32, p.accent, false);
      ctx.fillStyle = p.trim;
      ctx.fillRect(L * 0.66, s > 0 ? W * 0.44 : -W * 0.72, L * 0.16, W * 0.28);
    }
    ctx.fillStyle = makePlateGrad(ctx, W * 0.36, p);
    ctx.fillRect(-L * 0.76, -W * 0.28, L * 1.56, W * 0.56);
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-L * 0.76, -W * 0.28, L * 1.56, W * 0.56);
    drawBridgeTower(ctx, -L * 0.34, 0, 22, 13, p);
    return;
  }

  if (k === 'victrix') {
    // Wide squared ironclad brawler with heavy flared cheek rams & recessed breach mortar pit
    drawThrusters(ctx, [[-L * 0.92, W * 0.24, 6.2], [-L * 0.88, W * 0.66, 5.4]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.42],
      [L * 0.94, W * 0.88],
      [L * 0.52, W * 0.98],
      [-L * 0.72, W * 0.96],
      [-L * 0.9, W * 0.68],
      [-L * 0.88, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.1);
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.42, p);
      ctx.fillRect(L * 0.34, s > 0 ? W * 0.38 : -W * 0.82, L * 0.58, W * 0.44);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.85;
      ctx.strokeRect(L * 0.34, s > 0 ? W * 0.38 : -W * 0.82, L * 0.58, W * 0.44);
      ctx.fillStyle = '#0f141c';
      ctx.fillRect(L * 0.82, s * W * 0.56 - 2.8, L * 0.16, 5.6);
    }
    ctx.fillStyle = '#0b0e14';
    ctx.beginPath();
    ctx.arc(L * 0.14, 0, W * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.fillStyle = '#ff8833';
    ctx.beginPath();
    ctx.arc(L * 0.14, 0, W * 0.12, 0, Math.PI * 2);
    ctx.fill();
    drawBridgeTower(ctx, -L * 0.46, 0, 22, 14, p);
    drawWindowStrip(ctx, [[-L * 0.22, W * 0.58, 3.0, 1.1], [-L * 0.44, W * 0.64, 3.0, 1.1]], p.window);
    return;
  }

  if (k === 'legatus') {
    // Original Thanaric broadside ironclad cruiser: wide chamfered octagonal hull with twin stepped citadel ribs
    drawThrusters(ctx, [[-L * 0.9, W * 0.22, 4.8], [-L * 0.86, W * 0.62, 3.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.18],
      [L * 0.66, W * 0.72],
      [L * 0.24, W * 0.96],
      [-L * 0.54, W * 0.94],
      [-L * 0.88, W * 0.68],
      [-L * 0.88, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);

    // Broad stepped crimson armor citadel decks flanking dorsal ridge
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.45, p);
      ctx.fillRect(-L * 0.52, s > 0 ? W * 0.28 : -W * 0.74, L * 0.98, W * 0.46);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.75;
      ctx.strokeRect(-L * 0.52, s > 0 ? W * 0.28 : -W * 0.74, L * 0.98, W * 0.46);
    }
    ctx.fillStyle = p.hullDark;
    ctx.fillRect(-L * 0.62, -W * 0.18, L * 1.4, W * 0.36);
    drawBridgeTower(ctx, -L * 0.3, 0, 17, 11, p);
    drawDeckTurretDot(ctx, L * 0.44, 0, 2.4, p, true);
    drawDeckTurretDot(ctx, L * 0.14, W * 0.48, 2.1, p, true);
    drawWindowStrip(ctx, [[L * 0.26, W * 0.56, 2.6, 1.0], [-L * 0.22, W * 0.58, 2.6, 1.0]], p.window);
    return;
  }

  if (k === 'praetor') {
    // Bulky split-prow Gauss ram cruiser: thick twin armored rail jaws + broad swept rear hull
    drawThrusters(ctx, [[-L * 0.9, W * 0.24, 5.0], [-L * 0.84, W * 0.62, 3.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.14],
      [L * 0.94, W * 0.44],
      [L * 0.42, W * 0.62],
      [L * 0.08, W * 0.96],
      [-L * 0.68, W * 0.92],
      [-L * 0.88, W * 0.58],
      [-L * 0.86, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.36, p);
      ctx.fillRect(-L * 0.54, s > 0 ? W * 0.24 : -W * 0.72, L * 1.18, W * 0.48);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.75;
      ctx.strokeRect(-L * 0.54, s > 0 ? W * 0.24 : -W * 0.72, L * 1.18, W * 0.48);
    }
    ctx.fillStyle = '#070a10';
    ctx.fillRect(L * 0.06, -W * 0.12, L * 0.9, W * 0.24);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(L * 0.12, -W * 0.055, L * 0.82, W * 0.11);
    drawBridgeTower(ctx, -L * 0.36, 0, 17, 10.5, p);
    return;
  }

  if (k === 'aegis') {
    // Original heavy armored bastion dome cruiser: solid broad diamond-hex hull + raised central shield dome
    drawThrusters(ctx, [[-L * 0.9, W * 0.24, 4.4], [-L * 0.84, W * 0.58, 3.4]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.94, W * 0.22],
      [L * 0.46, W * 0.88],
      [-L * 0.22, W * 0.98],
      [-L * 0.78, W * 0.78],
      [-L * 0.9, W * 0.42],
      [-L * 0.86, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);

    // 4 heavy armored buttress slabs framing central shield dome
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
      ctx.fillStyle = makePlateGrad(ctx, W * 0.35, p);
      ctx.fillRect(-W * 0.18, -W * 0.84, W * 0.36, W * 1.68);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.7;
      ctx.strokeRect(-W * 0.18, -W * 0.84, W * 0.36, W * 1.68);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(L * 0.04, 0, W * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = p.hullDark;
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(L * 0.04, 0, W * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    drawBridgeTower(ctx, -L * 0.46, 0, 14, 9, p);
    return;
  }

  if (k === 'lancer') {
    // Original Thanaric heavy assault chevron frigate: thick forward-angled armored cheek shields & dual lance rails
    drawThrusters(ctx, [[-L * 0.88, W * 0.22, 4.0], [-L * 0.82, W * 0.54, 3.0]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.99, 0],
      [L * 0.68, W * 0.34],
      [L * 0.26, W * 0.96],
      [-L * 0.42, W * 0.92],
      [-L * 0.78, W * 0.62],
      [-L * 0.86, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 0.95);
    traceSymAngular(ctx, [[L * 0.68, W * 0.26], [L * 0.22, W * 0.78], [-L * 0.42, W * 0.68], [-L * 0.54, W * 0.22]]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#ffb85c';
      ctx.fillRect(L * 0.14, s * W * 0.2 - 1.5, L * 0.64, 3.0);
    }
    drawBridgeTower(ctx, -L * 0.36, 0, 12, 8, p);
    return;
  }

  if (k === 'vindicator') {
    // Heavy armored missile brick frigate: solid wide rectangular slab with twin recessed VLS cell bays
    drawThrusters(ctx, [[-L * 0.9, W * 0.22, 3.8], [-L * 0.86, W * 0.68, 3.2]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.92, W * 0.36],
      [L * 0.74, W * 0.94],
      [-L * 0.76, W * 0.96],
      [-L * 0.9, W * 0.64],
      [-L * 0.88, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.4, p);
      ctx.fillRect(-L * 0.56, s > 0 ? W * 0.36 : -W * 0.88, L * 1.16, W * 0.52);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.75;
      ctx.strokeRect(-L * 0.56, s > 0 ? W * 0.36 : -W * 0.88, L * 1.16, W * 0.52);
      ctx.fillStyle = '#ff9f43';
      for (let m = 0; m < 4; m++) {
        ctx.fillRect(-L * 0.44 + m * L * 0.25, s > 0 ? W * 0.48 : -W * 0.76, L * 0.16, W * 0.28);
      }
    }
    drawBridgeTower(ctx, -L * 0.26, 0, 13, 8.5, p);
    return;
  }

  if (k === 'hound') {
    // Bulky flared-bow EMP interdictor frigate: thick solid chisel-wedge prow with violet capacitor grille
    drawThrusters(ctx, [[-L * 0.88, W * 0.26, 3.6], [-L * 0.84, W * 0.6, 2.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.66],
      [L * 0.58, W * 0.96],
      [-L * 0.08, W * 0.74],
      [-L * 0.62, W * 0.82],
      [-L * 0.88, W * 0.56],
      [-L * 0.86, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.5, p);
    ctx.fillRect(L * 0.28, -W * 0.62, L * 0.52, W * 1.24);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(L * 0.76, -W * 0.56, L * 0.12, W * 1.12);
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(L * 0.34, s > 0 ? W * 0.3 : -W * 0.46, L * 0.36, W * 0.16);
    }
    drawBridgeTower(ctx, -L * 0.4, 0, 11, 7.5, p);
    return;
  }

  if (k === 'sentinel') {
    // Compact armored tri-block flak escort with flared broadside turret sponsons
    drawThrusters(ctx, [[-L * 0.84, W * 0.36, 2.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.2],
      [L * 0.44, W * 0.86],
      [-L * 0.24, W * 0.96],
      [-L * 0.78, W * 0.72],
      [-L * 0.84, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.9);
    traceSymAngular(ctx, [[L * 0.56, 0], [-L * 0.14, W * 0.66], [-L * 0.48, W * 0.32]]);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.7, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.65;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(L * 0.22, W * 0.64 - 1.3, L * 0.36, 2.6);
    ctx.fillRect(L * 0.22, -W * 0.64 - 1.3, L * 0.36, 2.6);
    drawBridgeTower(ctx, -L * 0.24, 0, 9, 6, p);
    return;
  }

  if (k === 'stalker') {
    // Angular recon prowler corvette: compact dart hull with tucked forward sensor prongs & swept stern fins
    drawThrusters(ctx, [[-L * 0.9, W * 0.24, 2.6]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.14],
      [L * 0.54, W * 0.42],
      [L * 0.14, W * 0.64],
      [-L * 0.52, W * 0.94],
      [-L * 0.88, W * 0.68],
      [-L * 0.84, 0],
    ]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#ffb85c';
    ctx.fillRect(L * 0.18, -W * 0.14, L * 0.32, W * 0.28);
    return;
  }

  if (k === 'piercer') {
    // Original Thanaric swept-arrowhead delta fighter (NO X-wing!)
    drawThrusters(ctx, [[-L * 0.82, W * 0.24, 2.1]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 1.0, 0],
      [L * 0.42, W * 0.26],
      [-L * 0.28, W * 0.96],
      [-L * 0.82, W * 0.72],
      [-L * 0.56, W * 0.32],
      [-L * 0.84, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.75);
    traceSymAngular(ctx, [[L * 0.38, W * 0.16], [-L * 0.26, W * 0.76], [-L * 0.56, W * 0.58], [-L * 0.32, W * 0.18]]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    ctx.fillStyle = '#ffb85c';
    ctx.fillRect(L * 0.18, -W * 0.1, L * 0.26, W * 0.2);
    return;
  }

  if (k === 'vulture') {
    // Original inverted-chevron razor interceptor (NO TIE fighter!)
    drawThrusters(ctx, [[-L * 0.72, 0, 2.2]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, 0],
      [L * 0.48, W * 0.22],
      [L * 0.62, W * 0.98],
      [L * 0.08, W * 0.88],
      [-L * 0.38, W * 0.34],
      [-L * 0.76, W * 0.22],
      [-L * 0.68, 0],
    ]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(L * 0.24, -W * 0.1, L * 0.24, W * 0.2);
    return;
  }

  if (k === 'aquilus') {
    // Original stubby twin-boom heavy ordnance bomber (NO Y-wing!)
    drawThrusters(ctx, [[-L * 0.86, W * 0.58, 2.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.92, W * 0.24],
      [L * 0.46, W * 0.94],
      [-L * 0.54, W * 0.94],
      [-L * 0.84, W * 0.52],
      [-L * 0.78, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.8);
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.32, p);
      ctx.fillRect(-L * 0.54, s > 0 ? W * 0.42 : -W * 0.76, L * 0.94, W * 0.34);
      ctx.fillStyle = '#ffae42';
      ctx.fillRect(-L * 0.18, s > 0 ? W * 0.5 : -W * 0.66, L * 0.42, W * 0.16);
    }
    return;
  }

  // === VANATI NAVAL GROUP (original industrial titanium/slate/cyan hulls — bulky, armored, imposing) ===
  if (k === 'defiler') {
    // Heavy staggered asymmetric EMP dreadnought: thick longer port EMP boom fused to wider starboard plasma hull
    drawThrusters(ctx, [[-L * 0.9, W * 0.26, 5.4], [-L * 0.86, W * 0.68, 4.4]], p.engine, p.plateDark);
    ctx.beginPath();
    ctx.moveTo(L * 0.99, -W * 0.1);
    ctx.lineTo(L * 0.96, -W * 0.68);
    ctx.lineTo(L * 0.2, -W * 0.98);
    ctx.lineTo(-L * 0.74, -W * 0.92);
    ctx.lineTo(-L * 0.9, -W * 0.44);
    ctx.lineTo(-L * 0.86, -W * 0.08);
    ctx.closePath();
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 1.0);
    ctx.beginPath();
    ctx.moveTo(L * 0.66, W * 0.08);
    ctx.lineTo(L * 0.52, W * 0.72);
    ctx.lineTo(-L * 0.08, W * 0.98);
    ctx.lineTo(-L * 0.78, W * 0.88);
    ctx.lineTo(-L * 0.9, W * 0.42);
    ctx.lineTo(-L * 0.86, W * 0.08);
    ctx.closePath();
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 1.0);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-L * 0.68, -W * 0.16, L * 1.28, W * 0.32);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(L * 0.38, -W * 0.52, L * 0.5, W * 0.26);
    ctx.fillStyle = p.trim;
    ctx.fillRect(-L * 0.52, -W * 0.06, L * 1.02, W * 0.12);
    drawHangarBay(ctx, -L * 0.18, W * 0.52, 16, 5.2, p.accent, false);
    drawBridgeTower(ctx, -L * 0.36, 0, 20, 11.5, p);
    return;
  }

  if (k === 'alpha') {
    // Massive parallel twin-slab open-runway flagship carrier
    drawThrusters(ctx, [[-L * 0.92, W * 0.24, 6.4], [-L * 0.88, W * 0.68, 5.2]], p.engine, p.plateDark);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.96, s * W * 0.24);
      ctx.lineTo(L * 0.88, s * W * 0.84);
      ctx.lineTo(L * 0.3, s * W * 0.98);
      ctx.lineTo(-L * 0.72, s * W * 0.98);
      ctx.lineTo(-L * 0.92, s * W * 0.68);
      ctx.lineTo(-L * 0.92, s * W * 0.22);
      ctx.closePath();
      ctx.fillStyle = makeHullGrad(ctx, W, p);
      ctx.fill();
      strokeCrispEdge(ctx, p, 1.0);
      drawHangarBay(ctx, L * 0.04, s * W * 0.6, L * 1.32, W * 0.32, p.accent, false);
    }
    ctx.fillStyle = '#0a1624';
    ctx.fillRect(-L * 0.86, -W * 0.22, L * 1.72, W * 0.44);
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.0;
    ctx.strokeRect(-L * 0.86, -W * 0.22, L * 1.72, W * 0.44);
    drawBridgeTower(ctx, -L * 0.22, W * 0.26, 26, 12, p);
    return;
  }

  if (k === 'zanshin') {
    // New Vanati Assault Battleship: razor split-mandible catamaran prow flanking forward Helix Rail channel + swept broadside wing sponsons
    drawThrusters(ctx, [[-L * 0.94, W * 0.34, 5.8], [-L * 0.90, W * 0.68, 4.8]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.24],
      [L * 0.94, W * 0.44],
      [L * 0.48, W * 0.44],
      [L * 0.44, W * 0.72],
      [L * 0.06, W * 0.98],
      [-L * 0.56, W * 1.0],
      [-L * 0.9, W * 0.74],
      [-L * 0.92, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);
    // Forward recessed Helix Magnetic Accelerator slot between assault mandibles
    ctx.fillStyle = '#081220';
    ctx.fillRect(L * 0.44, -W * 0.20, L * 0.52, W * 0.40);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(L * 0.48, -W * 0.09, L * 0.44, W * 0.18);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(L * 0.56 + i * L * 0.14, -W * 0.22, L * 0.05, W * 0.44);
    }
    // Swept broadside wing sponsons & turret circles
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.36, p);
      ctx.fillRect(-L * 0.66, s > 0 ? W * 0.34 : -W * 0.80, L * 0.96, W * 0.46);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.85;
      ctx.strokeRect(-L * 0.66, s > 0 ? W * 0.34 : -W * 0.80, L * 0.96, W * 0.46);
      drawDeckTurretDot(ctx, L * 0.08, s * W * 0.56, 3.8, p, false);
      drawDeckTurretDot(ctx, -L * 0.24, s * W * 0.54, 3.6, p, false);
    }
    drawDeckTurretDot(ctx, L * 0.46, 0, 4.8, p, false);
    drawBridgeTower(ctx, -L * 0.56, 0, 22, 13, p);
    return;
  }

  if (k === 'zanshin_carrier') {
    // Repurposed twin-spine hexagonal Vanati Carrier with central flight deck runway
    drawThrusters(ctx, [[-L * 0.92, W * 0.36, 5.6], [-L * 0.86, W * 0.72, 4.5]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.24],
      [L * 0.72, W * 0.72],
      [L * 0.14, W * 0.98],
      [-L * 0.56, W * 0.94],
      [-L * 0.9, W * 0.62],
      [-L * 0.9, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.38, p);
      ctx.fillRect(-L * 0.62, s > 0 ? W * 0.28 : -W * 0.78, L * 1.44, W * 0.5);
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-L * 0.62, s > 0 ? W * 0.28 : -W * 0.78, L * 1.44, W * 0.5);
    }
    drawHangarBay(ctx, L * 0.14, 0, L * 1.18, W * 0.34, p.accent, false);
    drawBridgeTower(ctx, -L * 0.48, 0, 20, 12, p);
    return;
  }

  if (k === 'revered') {
    // Bulky solid broad triangular tri-dock foundry carrier with 3 recessed launch bays
    drawThrusters(ctx, [[-L * 0.9, W * 0.26, 5.6], [-L * 0.84, W * 0.68, 4.6]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.28],
      [L * 0.42, W * 0.82],
      [-L * 0.38, W * 0.99],
      [-L * 0.86, W * 0.86],
      [-L * 0.88, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);
    drawHangarBay(ctx, L * 0.42, 0, L * 0.72, W * 0.34, p.accent, false);
    for (const s of [-1, 1]) {
      drawHangarBay(ctx, -L * 0.34, s * W * 0.56, L * 0.76, W * 0.32, p.accent, false);
    }
    ctx.beginPath();
    ctx.arc(-L * 0.04, 0, W * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    return;
  }

  if (k === 'yongsa') {
    // Heavy faceted diamond-chevron fast destroyer with integrated wide shoulder engine pods
    drawThrusters(ctx, [[-L * 0.92, W * 0.66, 5.2], [-L * 0.88, W * 0.22, 5.4]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 1.0, 0],
      [L * 0.58, W * 0.32],
      [L * 0.04, W * 0.82],
      [-L * 0.64, W * 0.98],
      [-L * 0.9, W * 0.72],
      [-L * 0.88, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.4, p);
      ctx.fillRect(-L * 0.78, s > 0 ? W * 0.48 : -W * 0.88, L * 0.68, W * 0.4);
      ctx.fillStyle = p.accent;
      ctx.fillRect(-L * 0.7, s > 0 ? W * 0.6 : -W * 0.76, L * 0.48, W * 0.16);
    }
    drawHangarBay(ctx, L * 0.06, 0, L * 0.68, W * 0.24, p.accent, false);
    drawBridgeTower(ctx, -L * 0.44, 0, 20, 11, p);
    return;
  }

  if (k === 'falk') {
    // Original wide modular flat-top escort carrier cruiser (NO Star Trek saucer!)
    drawThrusters(ctx, [[-L * 0.92, W * 0.32, 4.4], [-L * 0.88, W * 0.68, 3.8]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.54],
      [L * 0.72, W * 0.94],
      [-L * 0.76, W * 0.94],
      [-L * 0.92, W * 0.68],
      [-L * 0.9, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    drawHangarBay(ctx, L * 0.04, -W * 0.32, L * 1.38, W * 0.44, p.accent, false);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.4, p);
    ctx.fillRect(-L * 0.72, W * 0.24, L * 1.38, W * 0.52);
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(-L * 0.72, W * 0.24, L * 1.38, W * 0.52);
    drawBridgeTower(ctx, -L * 0.28, W * 0.5, 16, 9, p);
    return;
  }

  if (k === 'striker') {
    // Bulky broad-winged pentagonal missile salvo cruiser
    drawThrusters(ctx, [[-L * 0.84, 0, 4.6], [-L * 0.78, W * 0.48, 3.6]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.16],
      [L * 0.54, W * 0.72],
      [-L * 0.08, W * 0.98],
      [-L * 0.72, W * 0.92],
      [-L * 0.84, W * 0.52],
      [-L * 0.82, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(L * 0.38 - i * L * 0.22, s * (W * 0.32 + i * W * 0.14) - 2.4, 8.5, 4.8);
      }
    }
    drawBridgeTower(ctx, -L * 0.32, 0, 15, 9.5, p);
    return;
  }

  if (k === 'ghost') {
    // Original faceted stealth prism frigate (dark charcoal diamond-hex armor — NO B-2 copy!)
    drawThrusters(ctx, [[-L * 0.82, W * 0.26, 2.8]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.98, 0],
      [L * 0.36, W * 0.68],
      [-L * 0.18, W * 0.94],
      [-L * 0.76, W * 0.76],
      [-L * 0.84, W * 0.32],
      [-L * 0.78, 0],
    ]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 0.95;
    ctx.stroke();
    traceSymAngular(ctx, [[L * 0.66, 0], [L * 0.12, W * 0.44], [-L * 0.48, W * 0.46], [-L * 0.56, 0]]);
    ctx.fillStyle = '#182436';
    ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(L * 0.08, -W * 0.1, L * 0.34, W * 0.2);
    return;
  }

  if (k === 'bastion') {
    // Bulky solid U-shaped industrial drydock tender cradling armored cyan repair bay
    drawThrusters(ctx, [[-L * 0.9, W * 0.56, 3.8], [-L * 0.88, 0, 4.2]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.94, W * 0.46],
      [L * 0.88, W * 0.96],
      [-L * 0.76, W * 0.96],
      [-L * 0.9, W * 0.64],
      [-L * 0.9, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    ctx.fillStyle = '#0a1624';
    ctx.fillRect(L * 0.16, -W * 0.38, L * 0.82, W * 0.76);
    ctx.beginPath();
    ctx.arc(L * 0.52, 0, W * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawBridgeTower(ctx, -L * 0.36, 0, 13, 9, p);
    return;
  }

  if (k === 'wasp') {
    // Original chunky rectangular-prow gunship corvette (NO Millennium Falcon!)
    drawThrusters(ctx, [[-L * 0.88, W * 0.34, 3.2]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.34],
      [L * 0.86, W * 0.68],
      [L * 0.18, W * 0.94],
      [-L * 0.72, W * 0.88],
      [-L * 0.88, W * 0.52],
      [-L * 0.84, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.95);
    for (const s of [-1, 1]) {
      ctx.fillStyle = makePlateGrad(ctx, W * 0.35, p);
      ctx.fillRect(L * 0.26, s > 0 ? W * 0.22 : -W * 0.56, L * 0.62, W * 0.34);
      ctx.fillStyle = p.accent;
      ctx.fillRect(L * 0.72, s * W * 0.38 - 1.5, L * 0.24, 3.0);
    }
    drawBridgeTower(ctx, -L * 0.22, 0, 10, 6.5, p);
    return;
  }

  if (k === 'mantis') {
    // Original angular split-jaw EMP ambush corvette
    drawThrusters(ctx, [[-L * 0.86, W * 0.28, 3.0]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.34],
      [L * 0.64, W * 0.88],
      [-L * 0.34, W * 0.92],
      [-L * 0.82, W * 0.58],
      [-L * 0.84, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.95);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(L * 0.32, -W * 0.28, L * 0.66, W * 0.56);
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(L * 0.42, 0, W * 0.22, 0, Math.PI * 2);
    ctx.fill();
    drawBridgeTower(ctx, -L * 0.28, 0, 9.5, 6, p);
    return;
  }

  if (k === 'hornet') {
    // Original chunky wide-shouldered triple-barrel gatling corvette
    drawThrusters(ctx, [[-L * 0.88, W * 0.32, 2.8]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.92, W * 0.42],
      [L * 0.58, W * 0.94],
      [-L * 0.56, W * 0.92],
      [-L * 0.86, W * 0.56],
      [-L * 0.84, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.9);
    for (const yOff of [-W * 0.52, 0, W * 0.52]) {
      ctx.fillStyle = p.accent;
      ctx.fillRect(L * 0.46, yOff - 2, L * 0.48, 4);
    }
    ctx.fillStyle = p.bridgeGlass;
    ctx.fillRect(-L * 0.08, -W * 0.14, L * 0.28, W * 0.28);
    return;
  }

  if (k === 'lynx') {
    // Sleek forward-swept twin-fin superiority fighter
    drawThrusters(ctx, [[-L * 0.78, W * 0.24, 2.1]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 1.0, 0],
      [L * 0.52, W * 0.2],
      [L * 0.62, W * 0.96],
      [L * 0.16, W * 0.94],
      [-L * 0.28, W * 0.44],
      [-L * 0.82, W * 0.28],
      [-L * 0.76, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.75);
    traceSymAngular(ctx, [[L * 0.5, W * 0.86], [L * 0.16, W * 0.82], [-L * 0.22, W * 0.3], [L * 0.18, W * 0.32]]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    ctx.fillStyle = p.trim;
    ctx.fillRect(L * 0.18, -W * 0.08, L * 0.28, W * 0.16);
    return;
  }

  if (k === 'phantom') {
    // Razor needle-dart interceptor with swept-back blade wings & twin tail fins
    drawThrusters(ctx, [[-L * 0.68, 0, 2.1]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 1.0, 0],
      [L * 0.16, W * 0.38],
      [-L * 0.46, W * 0.96],
      [-L * 0.88, W * 0.68],
      [-L * 0.56, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.22, -W * 0.08, L * 0.28, W * 0.16);
    return;
  }

  if (k === 'spectre') {
    // Angular shuriken-facet EMP stealth strike fighter
    drawThrusters(ctx, [[-L * 0.48, W * 0.34, 2.0]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.98, 0],
      [L * 0.48, W * 0.46],
      [L * 0.24, W * 0.98],
      [-L * 0.58, W * 0.78],
      [-L * 0.24, W * 0.32],
      [-L * 0.64, 0],
    ]);
    ctx.fillStyle = makePlateGrad(ctx, W, p);
    ctx.fill();
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(L * 0.36, -W * 0.09, L * 0.44, W * 0.18);
    return;
  }

  if (k === 'reaper') {
    // Heavy twin-pod wedge torpedo bomber
    drawThrusters(ctx, [[-L * 0.82, W * 0.46, 2.4]], p.engine, p.plateDark);
    traceSymAngular(ctx, [
      [L * 0.9, W * 0.22],
      [L * 0.62, W * 0.78],
      [-L * 0.24, W * 0.98],
      [-L * 0.8, W * 0.72],
      [-L * 0.76, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.75;
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-L * 0.18, s > 0 ? W * 0.36 : -W * 0.68, L * 0.62, W * 0.32);
    }
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.16, -2, 5, 4);
    return;
  }

  // Revenant Defender: heavy diamond escort fighter with sleek segmented cyan shield vanes
  drawThrusters(ctx, [[-L * 0.84, W * 0.36, 2.5], [-L * 0.8, 0, 2.2]], p.engine, p.plateDark);
  traceSymAngular(ctx, [
    [L * 0.98, W * 0.14],
    [L * 0.56, W * 0.44],
    [L * 0.14, W * 0.86],
    [-L * 0.54, W * 0.82],
    [-L * 0.82, W * 0.42],
    [-L * 0.76, 0],
  ]);
  ctx.fillStyle = makeHullGrad(ctx, W, p);
  ctx.fill();
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.0;
  ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-L * 0.36, s > 0 ? W * 0.62 : -W * 0.78, L * 0.56, W * 0.16);
  }
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(L * 0.12, -W * 0.12, L * 0.26, W * 0.24);
  if (def.faction !== 'xyntaria') return;

  // === UNITED FEDERATION OF XYNTARIA (dark-green / emerald balanced warships & starfighters) ===
  if (k === 'resolute') {
    drawThrusters(ctx, [[-L * 0.94, W * 0.56, 5.2], [-L * 0.96, W * 0.22, 4.4]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.34],
      [L * 0.84, W * 0.86],
      [L * 0.14, W * 0.98],
      [-L * 0.72, W * 0.96],
      [-L * 0.98, W * 0.64],
      [-L * 0.96, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.1);
    drawHangarBay(ctx, L * 0.04, W * 0.58, L * 0.68, W * 0.26, p.accent, true);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.45, p);
    ctx.fillRect(-L * 0.54, -W * 0.28, L * 0.24, W * 0.56);
    drawBridgeTower(ctx, -L * 0.44, W * 0.56, 17, 10, p);
    return;
  }

  if (k === 'sovereign') {
    drawThrusters(ctx, [[-L * 0.98, 0, 6.4], [-L * 0.94, W * 0.34, 5.0], [-L * 0.90, W * 0.62, 4.0]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.22],
      [L * 0.72, W * 0.54],
      [L * 0.18, W * 0.92],
      [-L * 0.56, W * 0.98],
      [-L * 0.94, W * 0.74],
      [-L * 0.98, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.15);
    traceSymAngular(ctx, [[L * 0.84, W * 0.18], [L * 0.42, W * 0.48], [-L * 0.18, W * 0.72], [-L * 0.74, W * 0.68], [-L * 0.84, 0]]);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.75, p);
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = p.accent;
    ctx.fillRect(-L * 0.08, -W * 0.08, L * 0.54, W * 0.16);
    drawBridgeTower(ctx, -L * 0.36, 0, 20, 12, p);
    return;
  }

  if (k === 'vanguard') {
    drawThrusters(ctx, [[-L * 0.95, W * 0.24, 4.8], [-L * 0.88, W * 0.56, 3.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.99, W * 0.14],
      [L * 0.62, W * 0.42],
      [L * 0.16, W * 0.94],
      [-L * 0.44, W * 0.92],
      [-L * 0.84, W * 0.68],
      [-L * 0.96, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.38, -W * 0.06, L * 0.42, W * 0.12);
    drawBridgeTower(ctx, -L * 0.34, 0, 16, 10, p);
    return;
  }

  if (k === 'atlas') {
    drawThrusters(ctx, [[-L * 0.94, W * 0.22, 4.5], [-L * 0.88, W * 0.58, 3.6]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.96, W * 0.26],
      [L * 0.62, W * 0.86],
      [-L * 0.48, W * 0.96],
      [-L * 0.92, W * 0.68],
      [-L * 0.96, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);
    for (const s of [-1, 1]) {
      ctx.fillStyle = p.plateDark;
      ctx.fillRect(-L * 0.34, s > 0 ? W * 0.38 : -W * 0.72, L * 0.68, W * 0.34);
      ctx.fillStyle = p.trim;
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(-L * 0.28 + i * L * 0.105, s > 0 ? W * 0.46 : -W * 0.64, L * 0.065, W * 0.18);
      }
    }
    drawBridgeTower(ctx, -L * 0.42, 0, 15, 9.5, p);
    return;
  }

  if (k === 'concord' || k === 'tempest') {
    drawThrusters(ctx, [[-L * 0.92, W * 0.26, 3.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.20],
      [L * 0.46, W * 0.88],
      [-L * 0.46, W * 0.94],
      [-L * 0.90, W * 0.58],
      [-L * 0.94, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.5, p);
    ctx.fillRect(-L * 0.38, -W * 0.34, L * 0.66, W * 0.68);
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.75;
    ctx.strokeRect(-L * 0.38, -W * 0.34, L * 0.66, W * 0.68);
    drawBridgeTower(ctx, -L * 0.34, 0, 13, 8.5, p);
    return;
  }

  if (k === 'reclaimer') {
    drawThrusters(ctx, [[-L * 0.90, W * 0.36, 4.0]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, W * 0.34],
      [L * 0.90, W * 0.74],
      [L * 0.08, W * 0.88],
      [-L * 0.84, W * 0.86],
      [-L * 0.94, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.0);
    ctx.fillStyle = '#062015';
    ctx.fillRect(L * 0.16, -W * 0.28, L * 0.84, W * 0.56);
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.arc(L * 0.54, 0, W * 0.2, 0, Math.PI * 2);
    ctx.fill();
    drawBridgeTower(ctx, -L * 0.44, 0, 13, 8.5, p);
    return;
  }

  if (k === 'providence') {
    drawThrusters(ctx, [[-L * 0.92, W * 0.32, 4.0]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.94, W * 0.42],
      [L * 0.58, W * 0.96],
      [-L * 0.44, W * 0.96],
      [-L * 0.90, W * 0.64],
      [-L * 0.94, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 1.05);
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.58, -W * 0.42, L * 0.24, W * 0.84);
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(L * 0.14, 0, L * 0.88, -0.45, 0.45);
    ctx.stroke();
    drawBridgeTower(ctx, -L * 0.36, 0, 14, 9, p);
    return;
  }

  if (k === 'watcher' || k === 'concrete' || k === 'hawk') {
    drawThrusters(ctx, [[-L * 0.90, W * 0.28, 3.4]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.96, k === 'concrete' ? W * 0.44 : W * 0.16],
      [L * 0.54, W * 0.92],
      [-L * 0.56, W * 0.92],
      [-L * 0.90, W * 0.56],
      [-L * 0.92, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    applyMetallicShade(ctx, L, W, p);
    strokeCrispEdge(ctx, p, 0.95);
    ctx.fillStyle = makePlateGrad(ctx, W * 0.5, p);
    ctx.fillRect(-L * 0.36, -W * 0.38, L * 0.62, W * 0.76);
    if (k === 'watcher') {
      ctx.beginPath();
      ctx.arc(-L * 0.06, 0, W * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = p.accent;
      ctx.fill();
    }
    drawBridgeTower(ctx, -L * 0.34, 0, 11, 7.5, p);
    return;
  }

  if (k === 'swift' || k === 'sentry' || k === 'spear') {
    drawThrusters(ctx, [[-L * 0.88, W * 0.36, 2.8]], p.engine, p.hullDark);
    traceSymAngular(ctx, [
      [L * 0.98, k === 'spear' ? W * 0.22 : k === 'sentry' ? W * 0.32 : 0],
      [L * 0.44, W * 0.88],
      [-L * 0.42, W * 0.92],
      [-L * 0.88, W * 0.60],
      [-L * 0.90, 0],
    ]);
    ctx.fillStyle = makeHullGrad(ctx, W, p);
    ctx.fill();
    strokeCrispEdge(ctx, p, 0.9);
    ctx.fillStyle = p.trim;
    ctx.fillRect(L * 0.14, -W * 0.16, L * 0.44, W * 0.32);
    return;
  }

  if (
    paintNewOrCommandShip(ctx, def, p, {
      traceSymAngular,
      applyMetallicShade,
      strokeCrispEdge,
      makeHullGrad,
      makePlateGrad,
      drawThrusters,
      drawBridgeTower,
      drawHangarBay,
      drawWindowStrip,
      drawDeckTurretDot,
      drawLines,
    })
  ) {
    return;
  }

  // Xyntaria Strike Craft: talon, lightning, hammerhead, orca
  drawThrusters(ctx, [[-L * 0.82, W * 0.26, 2.1]], p.engine, p.hullDark);
  traceSymAngular(ctx, [
    [L * 0.98, k === 'hammerhead' ? W * 0.32 : 0],
    [L * 0.42, W * 0.94],
    [-L * 0.56, W * 0.86],
    [-L * 0.88, W * 0.44],
    [-L * 0.86, 0],
  ]);
  ctx.fillStyle = makeHullGrad(ctx, W, p);
  ctx.fill();
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = p.accent;
  ctx.fillRect(L * 0.12, -W * 0.12, L * 0.32, W * 0.24);
}

export function getShipSprite(def: UnitDef): SpriteEntry {
  const existing = spriteCache.get(def.id);
  if (existing) return existing;

  const scale = def.isStarfighter ? 4 : def.shipClass === 'corvette' ? 3 : 2.5;
  const pad = 22;
  const logicalW = def.length + pad * 2;
  const logicalH = def.width + pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(logicalW * scale);
  canvas.height = Math.ceil(logicalH * scale);

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(scale, scale);
    ctx.translate(logicalW / 2, logicalH / 2);
    paintUnit(ctx, def);
  }

  const entry: SpriteEntry = { canvas, logicalW, logicalH, scale };
  spriteCache.set(def.id, entry);
  return entry;
}

/** Draw a live zoomed preview of any unit onto an arbitrary canvas (for Ship Gallery / Unit Info) */
export function renderShipPreview(
  canvas: HTMLCanvasElement,
  def: UnitDef,
  angle = -0.35,
  zoom = 1
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 4, w * 0.5, h * 0.5, Math.max(w, h) * 0.58);
  if (def.faction === 'thanaric') {
    bg.addColorStop(0, 'rgba(180, 62, 42, 0.2)');
    bg.addColorStop(1, 'rgba(6, 9, 15, 0)');
  } else if (def.faction === 'xyntaria') {
    bg.addColorStop(0, 'rgba(34, 197, 94, 0.22)');
    bg.addColorStop(1, 'rgba(6, 9, 15, 0)');
  } else if (def.faction === 'dronos') {
    bg.addColorStop(0, 'rgba(234, 108, 36, 0.24)');
    bg.addColorStop(1, 'rgba(6, 9, 15, 0)');
  } else {
    bg.addColorStop(0, 'rgba(56, 189, 248, 0.2)');
    bg.addColorStop(1, 'rgba(6, 9, 15, 0)');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148, 178, 212, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.stroke();

  const sprite = getShipSprite(def);
  const fit = Math.min((w * 0.78) / def.length, (h * 0.72) / def.width) * zoom;

  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);

  ctx.save();
  ctx.translate(6, 10);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 0, def.length * fit * 0.46, def.width * fit * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.drawImage(
    sprite.canvas,
    (-sprite.logicalW * fit) / 2,
    (-sprite.logicalH * fit) / 2,
    sprite.logicalW * fit,
    sprite.logicalH * fit
  );

  ctx.restore();
}
