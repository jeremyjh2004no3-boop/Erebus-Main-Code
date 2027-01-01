import type { UnitDef } from '../data/types';

export interface SpritePalette {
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

export interface SpriteDrawHelpers {
  traceSymAngular: (ctx: CanvasRenderingContext2D, pts: [number, number][]) => void;
  applyMetallicShade: (ctx: CanvasRenderingContext2D, L: number, W: number, p: SpritePalette) => void;
  strokeCrispEdge: (ctx: CanvasRenderingContext2D, p: SpritePalette, lw?: number) => void;
  makeHullGrad: (ctx: CanvasRenderingContext2D, hw: number, p: SpritePalette) => CanvasGradient;
  makePlateGrad: (ctx: CanvasRenderingContext2D, hw: number, p: SpritePalette) => CanvasGradient;
  drawThrusters: (
    ctx: CanvasRenderingContext2D,
    nozzles: [number, number, number][],
    glowColor: string,
    housingColor: string,
  ) => void;
  drawBridgeTower: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    len: number,
    w: number,
    p: SpritePalette,
  ) => void;
  drawHangarBay: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    len: number,
    w: number,
    accent: string,
    sym?: boolean,
  ) => void;
  drawWindowStrip: (
    ctx: CanvasRenderingContext2D,
    spots: [number, number, number, number][],
    color: string,
    sym?: boolean,
  ) => void;
  drawDeckTurretDot: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    p: SpritePalette,
    sym?: boolean,
  ) => void;
  drawLines: (
    ctx: CanvasRenderingContext2D,
    lines: [number, number, number, number][],
    color: string,
    lw?: number,
    sym?: boolean,
  ) => void;
}

function drawFactionRoundel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  p: SpritePalette,
  faction: UnitDef['faction'],
  sym = true,
): void {
  const drawOne = (yy: number) => {
    ctx.save();
    ctx.translate(x, yy);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle =
      faction === 'thanaric' ? '#3a110e' : faction === 'xyntaria' ? '#082c1a' : faction === 'dronos' ? '#1e2228' : '#1b2838';
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = Math.max(0.7, r * 0.16);
    ctx.stroke();

    if (faction === 'thanaric') {
      // Crossed Imperial blade emblem
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = Math.max(0.7, r * 0.2);
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.5);
      ctx.lineTo(r * 0.5, r * 0.5);
      ctx.moveTo(r * 0.5, -r * 0.5);
      ctx.lineTo(-r * 0.5, r * 0.5);
      ctx.stroke();
    } else if (faction === 'xyntaria') {
      // Hexagonal neural core
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * r * 0.56;
        const py = Math.sin(a) * r * 0.56;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = p.accent;
      ctx.fill();
    } else if (faction === 'dronos') {
      // Industrial gear-crossbar stencil
      ctx.fillStyle = p.trim;
      ctx.fillRect(-r * 0.58, -r * 0.16, r * 1.16, r * 0.32);
      ctx.fillRect(-r * 0.16, -r * 0.58, r * 0.32, r * 1.16);
      ctx.fillStyle = '#1e2228';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Vanati Republic twin chevron
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = Math.max(0.7, r * 0.2);
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, -r * 0.36);
      ctx.lineTo(r * 0.18, 0);
      ctx.lineTo(-r * 0.48, r * 0.36);
      ctx.moveTo(-r * 0.02, -r * 0.36);
      ctx.lineTo(r * 0.58, 0);
      ctx.lineTo(-r * 0.02, r * 0.36);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawOne(y);
  if (sym && y !== 0) drawOne(-y);
}

function drawSpinalTrench(
  ctx: CanvasRenderingContext2D,
  xStart: number,
  xEnd: number,
  w: number,
  p: SpritePalette,
  vents = 4,
): void {
  const len = xEnd - xStart;
  ctx.save();
  ctx.fillStyle = '#070a0f';
  ctx.fillRect(xStart, -w / 2, len, w);
  ctx.strokeStyle = p.trim;
  ctx.lineWidth = 0.85;
  ctx.strokeRect(xStart, -w / 2, len, w);
  // Reactor glow vents down center
  const step = len / Math.max(1, vents + 1);
  for (let i = 1; i <= vents; i++) {
    const vx = xStart + i * step;
    ctx.fillStyle = p.window;
    ctx.globalAlpha = 0.92;
    ctx.fillRect(vx - 1.5, -w * 0.28, 3.0, w * 0.56);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = p.accent;
    ctx.fillRect(vx - 2.6, -w * 0.4, 5.2, w * 0.8);
  }
  ctx.restore();
}

function drawHullStripe(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w: number,
  color: string,
  sym = true,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  if (sym && (y1 !== 0 || y2 !== 0)) {
    ctx.moveTo(x1, -y1);
    ctx.lineTo(x2, -y2);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSymPlate(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  fill: string | CanvasGradient,
  stroke: string,
  lw = 0.75,
): void {
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], s * pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], s * pts[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function drawRunwayStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  w: number,
  p: SpritePalette,
  sym = true,
): void {
  const drawOne = (yy: number) => {
    ctx.save();
    ctx.fillStyle = '#0e131b';
    ctx.fillRect(x - len / 2, yy - w / 2, len, w);
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x - len / 2, yy - w / 2, len, w);
    ctx.strokeStyle = p.accent;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 0.9;
    ctx.setLineDash([4.2, 3.2]);
    ctx.beginPath();
    ctx.moveTo(x - len * 0.45, yy);
    ctx.lineTo(x + len * 0.45, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    // Hazard bow chevrons
    ctx.strokeStyle = p.window;
    ctx.lineWidth = 1.0;
    for (let c = 0; c < 2; c++) {
      const cx = x + len * (0.28 + c * 0.11);
      ctx.beginPath();
      ctx.moveTo(cx - 2.2, yy - w * 0.3);
      ctx.lineTo(cx + 1.8, yy);
      ctx.lineTo(cx - 2.2, yy + w * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawOne(y);
  if (sym && y !== 0) drawOne(-y);
}

function drawHullStamp(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.font = `700 ${Math.max(4.5, size)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.88;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function paintNewOrCommandShip(
  ctx: CanvasRenderingContext2D,
  def: UnitDef,
  p: SpritePalette,
  h: SpriteDrawHelpers,
): boolean {
  const L = def.length / 2;
  const W = def.width / 2;
  const k = def.spriteKey;

  // ---------------------------------------------------------------------------
  // 1. THREE ADMIRAL COMMAND SHIPS (Total War-style flagship command vessels)
  // ---------------------------------------------------------------------------
  if (k === 'thanaric_command_ship') {
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, W * 0.38, 3.6],
        [-L * 0.92, W * 0.14, 4.4],
      ],
      p.engine,
      p.hullDark,
    );
    h.traceSymAngular(ctx, [
      [L * 0.96, 0],
      [L * 0.90, W * 0.25],
      [L * 0.56, W * 0.54],
      [L * 0.22, W * 0.64],
      [-L * 0.10, W * 0.94],
      [-L * 0.56, W * 0.96],
      [-L * 0.88, W * 0.72],
      [-L * 0.94, W * 0.42],
      [-L * 0.94, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.15);

    // Gilded ram prow bulkhead
    h.traceSymAngular(ctx, [
      [L * 0.96, 0],
      [L * 0.90, W * 0.24],
      [L * 0.66, W * 0.40],
      [L * 0.60, 0],
    ]);
    ctx.fillStyle = p.trim;
    ctx.fill();
    h.strokeCrispEdge(ctx, p, 0.9);

    // Crimson ceremonial command banner wings
    drawSymPlate(
      ctx,
      [
        [L * 0.44, W * 0.24],
        [L * 0.16, W * 0.54],
        [-L * 0.16, W * 0.84],
        [-L * 0.60, W * 0.86],
        [-L * 0.72, W * 0.52],
        [-L * 0.66, W * 0.28],
      ],
      h.makePlateGrad(ctx, W, p),
      p.trim,
      1.0,
    );
    drawHullStripe(ctx, L * 0.42, W * 0.34, -L * 0.54, W * 0.80, 1.8, p.trim);
    drawSpinalTrench(ctx, -L * 0.08, L * 0.56, W * 0.24, p, 3);
    drawFactionRoundel(ctx, -L * 0.28, W * 0.55, Math.min(7.5, W * 0.22), p, 'thanaric');
    drawHullStamp(ctx, 'CMD-01', L * 0.30, -W * 0.34, W * 0.14, p.window);
    drawHullStamp(ctx, 'LEGATE', L * 0.30, W * 0.34, W * 0.12, p.window);
    h.drawWindowStrip(
      ctx,
      [
        [L * 0.14, W * 0.50, 4.5, 1.2],
        [-L * 0.34, W * 0.88, 6.2, 1.2],
      ],
      p.window,
    );
    h.drawDeckTurretDot(ctx, L * 0.34, W * 0.22, 2.4, p);
    h.drawDeckTurretDot(ctx, -L * 0.42, W * 0.68, 2.2, p);
    h.drawBridgeTower(ctx, -L * 0.24, 0, L * 0.36, W * 0.46, p);
    // Golden command halo ring
    ctx.save();
    ctx.strokeStyle = p.window;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-L * 0.24, 0, W * 0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return true;
  }

  if (k === 'vanati_command_ship') {
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, 0, 4.2],
        [-L * 0.78, W * 0.80, 2.8],
      ],
      p.engine,
      p.hullDark,
    );
    // Pylon struts
    drawSymPlate(
      ctx,
      [
        [L * 0.24, W * 0.22],
        [L * 0.02, W * 0.72],
        [-L * 0.36, W * 0.74],
        [-L * 0.50, W * 0.24],
      ],
      p.hullDark,
      p.seam,
      0.85,
    );
    // Center trimaran hull
    h.traceSymAngular(ctx, [
      [L * 0.98, 0],
      [L * 0.78, W * 0.15],
      [L * 0.32, W * 0.29],
      [-L * 0.64, W * 0.33],
      [-L * 0.92, W * 0.20],
      [-L * 0.92, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W * 0.45, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W * 0.36, p);
    h.strokeCrispEdge(ctx, p, 1.0);
    // Outer outriggers
    drawSymPlate(
      ctx,
      [
        [L * 0.56, W * 0.80],
        [L * 0.26, W * 0.96],
        [-L * 0.58, W * 0.96],
        [-L * 0.80, W * 0.82],
        [-L * 0.76, W * 0.66],
        [L * 0.18, W * 0.66],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      0.95,
    );
    drawHullStripe(ctx, L * 0.42, W * 0.81, -L * 0.62, W * 0.81, 2.2, p.accent);
    drawHullStripe(ctx, L * 0.72, 0, -L * 0.70, 0, 1.5, p.trim, false);
    drawFactionRoundel(ctx, -L * 0.04, W * 0.50, Math.min(6.2, W * 0.16), p, 'vanati');
    drawHullStamp(ctx, 'CMD-02', L * 0.24, 0, W * 0.13, p.plateLight);
    h.drawWindowStrip(ctx, [[-L * 0.06, W * 0.90, 8.5, 1.0]], p.window);
    h.drawDeckTurretDot(ctx, L * 0.46, 0, 2.2, p, false);
    // Tactical sky-blue holo-dome bridge
    ctx.save();
    ctx.beginPath();
    ctx.arc(-L * 0.12, 0, W * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = p.plateDark;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-L * 0.12, 0, W * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = p.bridgeGlass;
    ctx.fill();
    ctx.restore();
    return true;
  }

  if (k === 'dronos_command_ship') {
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, -W * 0.44, 3.6],
        [-L * 0.92, W * 0.12, 4.4],
        [-L * 0.86, W * 0.56, 3.0],
      ],
      p.engine,
      p.hullDark,
    );
    // Open midship lattice girder spine bridging split twin-barge hull
    ctx.fillStyle = p.hullDark;
    ctx.fillRect(0, -W * 0.24, L * 0.58, W * 0.48);
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(0, -W * 0.24, L * 0.58, W * 0.48);
    // Aft salvaged ore-barge hull
    ctx.beginPath();
    ctx.moveTo(-L * 0.02, W * 0.82);
    ctx.lineTo(-L * 0.42, W * 0.92);
    ctx.lineTo(-L * 0.90, W * 0.72);
    ctx.lineTo(-L * 0.95, -W * 0.58);
    ctx.lineTo(-L * 0.46, -W * 0.90);
    ctx.lineTo(-L * 0.02, -W * 0.84);
    ctx.closePath();
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.1);
    // Bow port barge + starboard weapon outrigger sponson
    ctx.beginPath();
    ctx.moveTo(L * 0.86, W * 0.16);
    ctx.lineTo(L * 0.05, W * 0.22);
    ctx.lineTo(L * 0.04, -W * 0.90);
    ctx.lineTo(L * 0.68, -W * 0.82);
    ctx.lineTo(L * 0.86, -W * 0.36);
    ctx.closePath();
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.strokeCrispEdge(ctx, p, 1.0);
    // Starboard forward weapon outrigger & sensor boom
    ctx.fillStyle = p.hullDark;
    ctx.fillRect(L * 0.18, W * 0.34, L * 0.38, W * 0.52);
    ctx.strokeStyle = p.trim;
    ctx.strokeRect(L * 0.18, W * 0.34, L * 0.38, W * 0.52);
    // Prow hazard bulldozer ram
    ctx.fillStyle = p.accent;
    ctx.fillRect(L * 0.84, -W * 0.50, L * 0.11, W * 0.66);
    // Bolted external coolant tank drums & hazard markings
    ctx.fillStyle = p.trim;
    ctx.fillRect(-L * 0.42, -W * 0.98, L * 0.34, W * 0.18);
    ctx.fillStyle = p.accent;
    ctx.fillRect(-L * 0.30, -W * 0.99, L * 0.07, W * 0.20);
    drawHullStripe(ctx, -L * 0.12, -W * 0.12, -L * 0.78, -W * 0.12, 2.6, p.trim, false);
    drawFactionRoundel(ctx, -L * 0.56, -W * 0.24, Math.min(6.0, W * 0.2), p, 'dronos', false);
    drawHullStamp(ctx, 'SIG-01', L * 0.34, -W * 0.34, W * 0.13, p.window);
    // Offset command cab & parabolic deep-space signal dish array
    ctx.fillStyle = p.hullDark;
    ctx.fillRect(-L * 0.28, -W * 0.66, L * 0.36, W * 0.44);
    ctx.fillStyle = p.hullDark;
    ctx.beginPath();
    ctx.arc(-L * 0.12, W * 0.44, W * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-L * 0.12, W * 0.44, W * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = p.window;
    ctx.fill();
    return true;
  }

  if (k === 'xyntaria_command_ship') {
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, -W * 0.16, 3.8],
        [-L * 0.86, W * 0.66, 3.0],
      ],
      p.engine,
      p.hullDark,
    );
    // Asymmetric main hull
    ctx.beginPath();
    ctx.moveTo(L * 0.90, -W * 0.06);
    ctx.lineTo(L * 0.70, W * 0.30);
    ctx.lineTo(-L * 0.14, W * 0.46);
    ctx.lineTo(-L * 0.84, W * 0.36);
    ctx.lineTo(-L * 0.92, 0);
    ctx.lineTo(-L * 0.84, -W * 0.44);
    ctx.lineTo(-L * 0.22, -W * 0.54);
    ctx.lineTo(L * 0.44, -W * 0.38);
    ctx.closePath();
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.05);

    // Port asymmetric sensor keel arm
    ctx.beginPath();
    ctx.moveTo(L * 0.96, W * 0.52);
    ctx.lineTo(L * 0.92, W * 0.78);
    ctx.lineTo(L * 0.20, W * 0.94);
    ctx.lineTo(-L * 0.84, W * 0.90);
    ctx.lineTo(-L * 0.90, W * 0.52);
    ctx.closePath();
    ctx.fillStyle = p.hullDark;
    ctx.fill();
    h.strokeCrispEdge(ctx, p, 0.95);
    drawHullStripe(ctx, L * 0.84, W * 0.66, -L * 0.74, W * 0.66, 2.2, p.accent, false);

    // Starboard emerald vane
    ctx.beginPath();
    ctx.moveTo(L * 0.28, -W * 0.44);
    ctx.lineTo(-L * 0.18, -W * 0.92);
    ctx.lineTo(-L * 0.68, -W * 0.88);
    ctx.lineTo(-L * 0.76, -W * 0.46);
    ctx.closePath();
    ctx.fillStyle = p.plateLight;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    drawFactionRoundel(ctx, L * 0.34, -W * 0.04, Math.min(6.6, W * 0.2), p, 'xyntaria', false);
    drawHullStamp(ctx, 'CMD-03', -L * 0.44, -W * 0.06, W * 0.13, p.window);
    h.drawWindowStrip(ctx, [[L * 0.16, W * 0.84, 7.5, 1.0]], p.window, false);
    // Hexagonal armored Neural Command Citadel + swept flanking relay fins
    const cx = -L * 0.12;
    const cz = -W * 0.04;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * W * 0.24;
      const py = cz + Math.sin(a) * W * 0.24;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = p.hullDark;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * W * 0.13;
      const py = cz + Math.sin(a) * W * 0.13;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = p.accent;
    ctx.fill();

    // Swept flanking obsidian relay fins
    for (const s of [-1, 1] as const) {
      ctx.fillStyle = p.hullDark;
      ctx.fillRect(cx - L * 0.14, cz + s * W * 0.22 - 1.5, L * 0.22, 3.0);
      ctx.fillStyle = p.accent;
      ctx.fillRect(cx - L * 0.08, cz + s * W * 0.24 - 0.55, L * 0.12, 1.1);
    }
    ctx.restore();
    return true;
  }

  // ---------------------------------------------------------------------------
  // 2. VANATI REPUBLIC CONCEPT SHIPS (8 sleek trimaran/catamaran/winged/halo hulls)
  // ---------------------------------------------------------------------------
  const drawVanatiHoloDome = (cx: number, cy: number, r: number, outerHalo = false) => {
    ctx.save();
    if (outerHalo) {
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
    ctx.fillStyle = p.plateDark;
    ctx.fill();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    ctx.fillStyle = p.bridgeGlass;
    ctx.fill();
    ctx.restore();
  };

  if (k === 'solaria') {
    // Sleek needle-nosed TRIMARAN rail-sniper cruiser
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, 0, 3.0],
        [-L * 0.80, W * 0.72, 2.2],
      ],
      p.engine,
      p.hullDark,
    );
    drawSymPlate(
      ctx,
      [
        [L * 0.04, W * 0.24],
        [-L * 0.24, W * 0.68],
        [-L * 0.56, W * 0.68],
        [-L * 0.44, W * 0.24],
      ],
      p.hullDark,
      p.seam,
      0.8,
    );
    h.traceSymAngular(ctx, [
      [L * 0.99, 0],
      [L * 0.64, W * 0.16],
      [L * 0.16, W * 0.28],
      [-L * 0.74, W * 0.30],
      [-L * 0.90, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W * 0.4, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W * 0.36, p);
    h.strokeCrispEdge(ctx, p, 0.95);
    drawSymPlate(
      ctx,
      [
        [L * 0.32, W * 0.72],
        [L * 0.08, W * 0.90],
        [-L * 0.72, W * 0.90],
        [-L * 0.84, W * 0.72],
        [-L * 0.74, W * 0.56],
        [L * 0.06, W * 0.56],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      0.85,
    );
    drawHullStripe(ctx, L * 0.24, W * 0.72, -L * 0.68, W * 0.72, 1.8, p.accent);
    drawHullStripe(ctx, L * 0.88, 0, L * 0.20, 0, 2.0, p.window, false);
    drawFactionRoundel(ctx, -L * 0.24, W * 0.48, Math.min(4.8, W * 0.14), p, 'vanati');
    drawHullStamp(ctx, 'CA-11', -L * 0.36, W * 0.72, W * 0.12, p.plateLight);
    drawVanatiHoloDome(-L * 0.34, 0, W * 0.18);
    return true;
  }

  if (k === 'cyrus') {
    // Graceful FORWARD-SWEPT gull-wing cruiser
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, 0, 3.0],
        [-L * 0.28, W * 0.86, 2.1],
      ],
      p.engine,
      p.hullDark,
    );
    drawSymPlate(
      ctx,
      [
        [L * 0.44, W * 0.86],
        [L * 0.08, W * 0.94],
        [-L * 0.46, W * 0.34],
        [L * 0.08, W * 0.32],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      0.9,
    );
    h.traceSymAngular(ctx, [
      [L * 0.99, 0],
      [L * 0.62, W * 0.24],
      [L * 0.06, W * 0.40],
      [-L * 0.68, W * 0.38],
      [-L * 0.90, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W * 0.45, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W * 0.45, p);
    h.strokeCrispEdge(ctx, p, 0.95);
    drawHullStripe(ctx, L * 0.42, W * 0.84, -L * 0.32, W * 0.42, 1.8, p.accent);
    drawSymPlate(
      ctx,
      [
        [L * 0.64, W * 0.86],
        [L * 0.34, W * 0.96],
        [-L * 0.26, W * 0.96],
        [-L * 0.32, W * 0.82],
        [-L * 0.24, W * 0.74],
        [L * 0.36, W * 0.74],
      ],
      p.hullDark,
      p.trim,
      0.8,
    );
    drawFactionRoundel(ctx, L * 0.04, W * 0.58, Math.min(4.8, W * 0.14), p, 'vanati');
    drawVanatiHoloDome(-L * 0.32, 0, W * 0.18);
    return true;
  }

  if (k === 'astra') {
    // Open-channel CATAMARAN Strike Carrier (little sister to Alpha Carrier!)
    h.drawThrusters(
      ctx,
      [
        [-L * 0.92, W * 0.66, 3.0],
        [-L * 0.90, W * 0.40, 2.3],
      ],
      p.engine,
      p.hullDark,
    );
    // Open central recessed runway channel
    drawRunwayStrip(ctx, 0, 0, L * 1.66, W * 0.52, p, false);
    // Twin outer beveled catamaran flight hulls
    drawSymPlate(
      ctx,
      [
        [L * 0.96, W * 0.30],
        [L * 0.68, W * 0.72],
        [L * 0.12, W * 0.96],
        [-L * 0.72, W * 0.96],
        [-L * 0.92, W * 0.68],
        [-L * 0.92, W * 0.30],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      1.05,
    );
    drawHullStripe(ctx, L * 0.72, W * 0.36, -L * 0.72, W * 0.36, 1.8, p.accent);
    drawFactionRoundel(ctx, -L * 0.48, W * 0.62, Math.min(5.6, W * 0.16), p, 'vanati');
    drawHullStamp(ctx, 'CVL-05', L * 0.38, -W * 0.56, W * 0.12, p.plateLight);
    h.drawWindowStrip(ctx, [[L * 0.12, W * 0.90, 8, 0.9]], p.window);
    drawVanatiHoloDome(-L * 0.18, W * 0.64, W * 0.15, false);
    return true;
  }

  if (k === 'zephyr') {
    // Triple-hull TRIMARAN Supercarrier
    h.drawThrusters(
      ctx,
      [
        [-L * 0.92, 0, 4.0],
        [-L * 0.90, W * 0.72, 3.4],
        [-L * 0.88, W * 0.50, 2.5],
      ],
      p.engine,
      p.hullDark,
    );
    // Cross-trusses across open air channels
    for (const tx of [-0.52, -0.06, 0.38]) {
      ctx.fillStyle = p.hullDark;
      ctx.fillRect(L * tx - 3, -W * 0.62, 6, W * 1.24);
    }
    // Central spine hull
    h.traceSymAngular(ctx, [
      [L * 0.98, 0],
      [L * 0.70, W * 0.18],
      [L * 0.22, W * 0.28],
      [-L * 0.66, W * 0.28],
      [-L * 0.92, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W * 0.35, p);
    ctx.fill();
    h.strokeCrispEdge(ctx, p, 0.95);
    // Twin floating outboard flight decks
    drawSymPlate(
      ctx,
      [
        [L * 0.86, W * 0.50],
        [L * 0.62, W * 0.96],
        [-L * 0.68, W * 0.96],
        [-L * 0.90, W * 0.70],
        [-L * 0.90, W * 0.44],
        [L * 0.56, W * 0.44],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      1.0,
    );
    drawRunwayStrip(ctx, -L * 0.02, W * 0.70, L * 1.48, W * 0.34, p, true);
    drawHullStripe(ctx, L * 0.70, W * 0.92, -L * 0.62, W * 0.92, 1.8, p.accent);
    drawHullStamp(ctx, 'CV-09', L * 0.22, 0, W * 0.12, p.plateLight);
    drawVanatiHoloDome(-L * 0.24, 0, W * 0.20, true);
    return true;
  }

  if (k === 'halcyon') {
    // Ultra-sleek quad-wing long-nacelle battlecruiser
    h.drawThrusters(
      ctx,
      [
        [-L * 0.92, 0, 3.6],
        [-L * 0.90, W * 0.78, 3.2],
      ],
      p.engine,
      p.hullDark,
    );
    drawSymPlate(
      ctx,
      [
        [L * 0.20, W * 0.24],
        [-L * 0.08, W * 0.78],
        [-L * 0.58, W * 0.78],
        [-L * 0.46, W * 0.24],
      ],
      p.hullDark,
      p.seam,
      0.85,
    );
    h.traceSymAngular(ctx, [
      [L * 0.99, 0],
      [L * 0.68, W * 0.18],
      [L * 0.22, W * 0.32],
      [-L * 0.70, W * 0.32],
      [-L * 0.92, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W * 0.4, p);
    ctx.fill();
    h.strokeCrispEdge(ctx, p, 1.0);
    // Huge elongated outboard blue ion nacelles
    drawSymPlate(
      ctx,
      [
        [L * 0.58, W * 0.78],
        [L * 0.32, W * 0.96],
        [-L * 0.76, W * 0.96],
        [-L * 0.92, W * 0.78],
        [-L * 0.78, W * 0.60],
        [L * 0.28, W * 0.60],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      0.95,
    );
    drawHullStripe(ctx, L * 0.42, W * 0.78, -L * 0.74, W * 0.78, 2.2, p.accent);
    drawHullStripe(ctx, L * 0.86, 0, L * 0.24, 0, 2.2, p.window, false);
    drawFactionRoundel(ctx, -L * 0.14, W * 0.78, Math.min(5.2, W * 0.15), p, 'vanati');
    drawVanatiHoloDome(-L * 0.38, 0, W * 0.19, true);
    return true;
  }

  if (k === 'altair') {
    // Broad-winged CATAMARAN dreadnought with glowing central plasma-core orb
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, W * 0.46, 3.6],
        [-L * 0.82, W * 0.84, 2.6],
      ],
      p.engine,
      p.hullDark,
    );
    for (const tx of [-0.56, -0.18, 0.46]) {
      ctx.fillStyle = p.hullDark;
      ctx.fillRect(L * tx - 4, -W * 0.45, 8, W * 0.9);
    }
    drawSymPlate(
      ctx,
      [
        [L * 0.98, W * 0.18],
        [L * 0.66, W * 0.52],
        [L * 0.10, W * 0.78],
        [-L * 0.68, W * 0.78],
        [-L * 0.90, W * 0.48],
        [-L * 0.90, W * 0.20],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      1.05,
    );
    drawHullStripe(ctx, L * 0.72, W * 0.44, -L * 0.58, W * 0.44, 2.0, p.accent);
    // Glowing suspended core orb inside central channel
    ctx.save();
    ctx.beginPath();
    ctx.arc(L * 0.16, 0, W * 0.20, 0, Math.PI * 2);
    ctx.fillStyle = p.window;
    ctx.fill();
    ctx.strokeStyle = p.trim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
    drawFactionRoundel(ctx, -L * 0.36, W * 0.48, Math.min(6.0, W * 0.16), p, 'vanati');
    drawVanatiHoloDome(-L * 0.52, 0, W * 0.20, true);
    return true;
  }

  if (k === 'orion' || k === 'meridian') {
    const isHalo = k === 'meridian';
    h.drawThrusters(
      ctx,
      [
        [-L * 0.92, 0, isHalo ? 4.4 : 3.8],
        [-L * 0.88, W * 0.80, isHalo ? 3.8 : 3.2],
      ],
      p.engine,
      p.hullDark,
    );
    // Swept outrigger pylons
    drawSymPlate(
      ctx,
      [
        [L * 0.34, W * 0.26],
        [L * 0.08, W * 0.76],
        [-L * 0.56, W * 0.76],
        [-L * 0.44, W * 0.26],
      ],
      p.hullDark,
      p.seam,
      0.9,
    );
    // Meridian celestial halo gravity-lens ring!
    if (isHalo) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(L * 0.02, 0, W * 0.78, 0, Math.PI * 2);
      ctx.strokeStyle = p.hullDark;
      ctx.lineWidth = 5.0;
      ctx.stroke();
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }
    // Center trimaran hull
    h.traceSymAngular(ctx, [
      [L * 0.98, 0],
      [L * 0.72, W * 0.20],
      [L * 0.22, W * 0.34],
      [-L * 0.72, W * 0.34],
      [-L * 0.92, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W * 0.45, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W * 0.42, p);
    h.strokeCrispEdge(ctx, p, 1.1);
    // Monumental outer battle-hull nacelles
    drawSymPlate(
      ctx,
      [
        [L * 0.70, W * 0.80],
        [L * 0.42, W * 0.97],
        [-L * 0.78, W * 0.97],
        [-L * 0.92, W * 0.80],
        [-L * 0.78, W * 0.62],
        [L * 0.38, W * 0.62],
      ],
      h.makeHullGrad(ctx, W, p),
      p.seam,
      1.05,
    );
    drawHullStripe(ctx, L * 0.56, W * 0.80, -L * 0.72, W * 0.80, 2.2, p.accent);
    if (isHalo) {
      drawHullStripe(ctx, L * 0.88, 0, L * 0.24, 0, 2.4, p.window, false);
    }
    drawFactionRoundel(ctx, -L * 0.12, W * 0.80, Math.min(6.4, W * 0.16), p, 'vanati');
    drawHullStamp(ctx, isHalo ? 'SBB-01' : 'BB-18', L * 0.26, W * 0.80, W * 0.10, p.plateLight);
    drawVanatiHoloDome(-L * 0.26, 0, W * (isHalo ? 0.24 : 0.22), true);
    return true;
  }

  // ---------------------------------------------------------------------------
  // 3. THANARIC IMPERIAL NAVY CONCEPT SHIPS (8 hero hulls: iron, crimson, gold)
  // ---------------------------------------------------------------------------
  if (k === 'valk' || k === 'morgath') {
    const isRepair = k === 'morgath';
    h.drawThrusters(
      ctx,
      [
        [-L * 0.90, W * 0.26, 2.9],
        [-L * 0.88, W * 0.58, 2.3],
      ],
      p.engine,
      p.hullDark,
    );
    h.traceSymAngular(ctx, [
      [L * 0.96, W * (isRepair ? 0.38 : 0.22)],
      [L * 0.72, W * 0.62],
      [L * 0.16, W * 0.86],
      [-L * 0.64, W * 0.92],
      [-L * 0.92, W * 0.62],
      [-L * 0.92, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.0);
    drawSymPlate(
      ctx,
      [
        [L * 0.62, W * 0.24],
        [L * 0.12, W * 0.68],
        [-L * 0.62, W * 0.74],
        [-L * 0.66, W * 0.30],
      ],
      h.makePlateGrad(ctx, W, p),
      p.trim,
      0.9,
    );
    if (isRepair) {
      h.drawHangarBay(ctx, L * 0.12, 0, L * 0.96, W * 0.36, p.trim, false);
    } else {
      // Twin rows of VLS missile silo cells
      ctx.save();
      for (let i = 0; i < 4; i++) {
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#0e1116';
          ctx.fillRect(L * (0.48 - i * 0.22), s * W * 0.42 - 2.2, 4.4, 4.4);
          ctx.strokeStyle = p.trim;
          ctx.lineWidth = 0.7;
          ctx.strokeRect(L * (0.48 - i * 0.22), s * W * 0.42 - 2.2, 4.4, 4.4);
        }
      }
      ctx.restore();
    }
    drawFactionRoundel(ctx, -L * 0.28, W * 0.50, Math.min(5.4, W * 0.16), p, 'thanaric');
    h.drawDeckTurretDot(ctx, L * 0.44, W * 0.26, 1.9, p);
    h.drawWindowStrip(ctx, [[-L * 0.20, W * 0.84, 6.2, 0.95]], p.window);
    h.drawBridgeTower(ctx, -L * 0.28, 0, L * 0.30, W * 0.40, p);
    return true;
  }

  if (k === 'thorax') {
    h.drawThrusters(
      ctx,
      [
        [-L * 0.92, W * 0.20, 3.2],
        [-L * 0.88, W * 0.52, 2.5],
      ],
      p.engine,
      p.hullDark,
    );
    h.traceSymAngular(ctx, [
      [L * 0.98, W * 0.14],
      [L * 0.86, W * 0.44],
      [L * 0.18, W * 0.76],
      [-L * 0.62, W * 0.94],
      [-L * 0.92, W * 0.68],
      [-L * 0.94, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.05);
    drawSymPlate(
      ctx,
      [
        [L * 0.84, W * 0.16],
        [L * 0.22, W * 0.56],
        [-L * 0.64, W * 0.78],
        [-L * 0.70, W * 0.34],
        [L * 0.14, W * 0.18],
      ],
      h.makePlateGrad(ctx, W, p),
      p.trim,
      0.95,
    );
    drawSpinalTrench(ctx, -L * 0.04, L * 0.92, W * 0.20, p, 4);
    drawFactionRoundel(ctx, -L * 0.32, W * 0.54, Math.min(5.8, W * 0.17), p, 'thanaric');
    h.drawDeckTurretDot(ctx, L * 0.38, W * 0.34, 2.1, p);
    h.drawWindowStrip(ctx, [[L * 0.06, W * 0.72, 6.2, 0.95]], p.window);
    h.drawBridgeTower(ctx, -L * 0.28, 0, L * 0.32, W * 0.40, p);
    return true;
  }

  if (k === 'gorath' || k === 'krell') {
    const isTwinProw = k === 'krell';
    h.drawThrusters(
      ctx,
      [
        [-L * 0.92, W * 0.18, 3.6],
        [-L * 0.90, W * 0.48, 3.0],
        [-L * 0.88, W * 0.74, 2.3],
      ],
      p.engine,
      p.hullDark,
    );
    h.traceSymAngular(ctx, [
      [L * 0.98, isTwinProw ? W * 0.28 : W * 0.12],
      [L * 0.84, W * 0.52],
      [L * 0.16, W * 0.86],
      [-L * 0.62, W * 0.96],
      [-L * 0.92, W * 0.70],
      [-L * 0.94, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.1);
    drawSymPlate(
      ctx,
      [
        [L * 0.86, W * 0.22],
        [L * 0.26, W * 0.68],
        [-L * 0.60, W * 0.82],
        [-L * 0.70, W * 0.38],
        [-L * 0.12, W * 0.24],
      ],
      h.makePlateGrad(ctx, W, p),
      p.trim,
      1.0,
    );
    drawHullStripe(ctx, L * 0.78, W * 0.30, -L * 0.52, W * 0.76, 1.8, p.trim);
    drawSpinalTrench(ctx, -L * 0.08, L * 0.86, W * 0.22, p, 4);
    drawFactionRoundel(ctx, -L * 0.24, W * 0.56, Math.min(6.8, W * 0.18), p, 'thanaric');
    drawHullStamp(ctx, isTwinProw ? 'BC-12' : 'BC-09', L * 0.44, -W * 0.36, W * 0.12, p.window);
    h.drawDeckTurretDot(ctx, L * 0.52, W * 0.36, 2.3, p);
    h.drawDeckTurretDot(ctx, -L * 0.42, W * 0.64, 2.2, p);
    h.drawWindowStrip(
      ctx,
      [
        [L * 0.22, W * 0.74, 7.2, 1.0],
        [-L * 0.30, W * 0.90, 8.0, 1.0],
      ],
      p.window,
    );
    h.drawBridgeTower(ctx, -L * 0.28, 0, L * 0.36, W * 0.44, p);
    return true;
  }

  if (k === 'tarkan') {
    h.drawThrusters(
      ctx,
      [
        [-L * 0.92, W * 0.18, 3.8],
        [-L * 0.90, W * 0.50, 3.2],
        [-L * 0.88, W * 0.76, 2.5],
      ],
      p.engine,
      p.hullDark,
    );
    h.traceSymAngular(ctx, [
      [L * 0.96, W * 0.52],
      [L * 0.84, W * 0.86],
      [L * 0.18, W * 0.96],
      [-L * 0.64, W * 0.96],
      [-L * 0.92, W * 0.74],
      [-L * 0.94, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.15);
    // Crimson armored carrier wing slabs flanking central launch trench
    drawSymPlate(
      ctx,
      [
        [L * 0.86, W * 0.36],
        [L * 0.74, W * 0.80],
        [-L * 0.64, W * 0.84],
        [-L * 0.74, W * 0.38],
      ],
      h.makePlateGrad(ctx, W, p),
      p.trim,
      1.0,
    );
    drawRunwayStrip(ctx, L * 0.04, 0, L * 1.56, W * 0.44, p, false);
    drawFactionRoundel(ctx, -L * 0.34, W * 0.60, Math.min(6.6, W * 0.16), p, 'thanaric');
    drawHullStamp(ctx, 'CV-11', L * 0.54, -W * 0.60, W * 0.11, p.window);
    h.drawWindowStrip(ctx, [[-L * 0.10, W * 0.92, 9.5, 1.0]], p.window);
    h.drawDeckTurretDot(ctx, L * 0.60, W * 0.62, 2.2, p);
    h.drawBridgeTower(ctx, -L * 0.34, W * 0.58, L * 0.32, W * 0.28, p);
    return true;
  }

  if (k === 'skaar' || k === 'voran') {
    const isSuper = k === 'voran';
    h.drawThrusters(
      ctx,
      [
        [-L * 0.94, W * 0.14, isSuper ? 4.6 : 3.8],
        [-L * 0.92, W * 0.38, isSuper ? 4.0 : 3.2],
        [-L * 0.90, W * 0.62, isSuper ? 3.2 : 2.6],
        ...(isSuper ? ([[-L * 0.86, W * 0.80, 2.5]] as [number, number, number][]) : []),
      ],
      p.engine,
      p.hullDark,
    );
    h.traceSymAngular(ctx, [
      [L * 0.98, isSuper ? W * 0.22 : W * 0.14],
      [L * 0.88, W * 0.48],
      [L * 0.32, W * 0.82],
      [-L * 0.08, W * 0.96],
      [-L * 0.62, W * 0.96],
      [-L * 0.92, W * 0.74],
      [-L * 0.96, 0],
    ]);
    ctx.fillStyle = h.makeHullGrad(ctx, W, p);
    ctx.fill();
    h.applyMetallicShade(ctx, L, W, p);
    h.strokeCrispEdge(ctx, p, 1.2);

    // Swept crimson Imperial armor plates matching Imperator flagship craft
    drawSymPlate(
      ctx,
      [
        [L * 0.86, W * 0.24],
        [L * 0.64, W * 0.52],
        [L * 0.16, W * 0.78],
        [-L * 0.62, W * 0.86],
        [-L * 0.76, W * 0.48],
        [-L * 0.66, W * 0.26],
      ],
      h.makePlateGrad(ctx, W, p),
      p.trim,
      1.1,
    );
    drawHullStripe(ctx, L * 0.80, W * 0.30, -L * 0.58, W * 0.78, isSuper ? 2.4 : 1.9, p.trim);
    drawSpinalTrench(ctx, -L * 0.12, L * 0.88, W * (isSuper ? 0.26 : 0.22), p, isSuper ? 5 : 4);
    drawFactionRoundel(ctx, -L * 0.22, W * 0.54, Math.min(8.5, W * 0.18), p, 'thanaric');
    drawHullStamp(ctx, isSuper ? 'SBB-02' : 'BB-19', L * 0.46, -W * 0.34, W * 0.11, p.window);
    drawHullStamp(ctx, isSuper ? 'VORAN' : 'SKAAR', L * 0.46, W * 0.34, W * 0.095, p.window);
    h.drawWindowStrip(
      ctx,
      [
        [L * 0.30, W * 0.70, 8.5, 1.05],
        [-L * 0.32, W * 0.90, 10.0, 1.05],
      ],
      p.window,
    );
    h.drawDeckTurretDot(ctx, L * 0.60, W * 0.36, isSuper ? 2.8 : 2.3, p);
    h.drawDeckTurretDot(ctx, L * 0.16, W * 0.56, isSuper ? 2.7 : 2.2, p);
    h.drawDeckTurretDot(ctx, -L * 0.46, W * 0.68, isSuper ? 2.7 : 2.2, p);
    h.drawBridgeTower(ctx, -L * 0.30, 0, L * 0.38, W * 0.46, p);
    return true;
  }

  return false;
}
