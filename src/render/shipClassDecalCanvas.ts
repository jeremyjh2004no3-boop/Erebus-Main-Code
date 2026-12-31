import { TACTICAL_DECALS, type TacticalDecalId } from '../data/shipClassDecals';

interface CompiledShape {
  path: Path2D;
  mode: 'fill' | 'stroke' | 'evenodd';
  strokeWidth: number;
  opacity: number;
}

const COMPILED_CACHE = new Map<TacticalDecalId, CompiledShape[]>();
const STAMP_CACHE = new Map<string, HTMLCanvasElement>();

function getCompiledShapes(id: TacticalDecalId): CompiledShape[] {
  const existing = COMPILED_CACHE.get(id);
  if (existing) return existing;
  const spec = TACTICAL_DECALS[id];
  const compiled: CompiledShape[] = spec.shapes.map((s) => ({
    path: new Path2D(s.d),
    mode: s.mode,
    strokeWidth: s.strokeWidth ?? 1.6,
    opacity: s.opacity ?? 1,
  }));
  COMPILED_CACHE.set(id, compiled);
  return compiled;
}

function getDecalStamp(id: TacticalDecalId, color: string): HTMLCanvasElement {
  const key = `${id}|${color}`;
  const cached = STAMP_CACHE.get(key);
  if (cached) return cached;

  const stampSize = 48;
  const canvas = document.createElement('canvas');
  canvas.width = stampSize;
  canvas.height = stampSize;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const scale = stampSize / 24;
    const shapes = getCompiledShapes(id);
    ctx.save();
    ctx.scale(scale, scale);

    // Subtle dark halo outline so gold decals stay crisp over bright hulls/shields/beams
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const s of shapes) {
      ctx.globalAlpha = 0.85 * s.opacity;
      ctx.strokeStyle = '#040810';
      if (s.mode === 'stroke') {
        ctx.lineWidth = s.strokeWidth + 1.5;
        ctx.stroke(s.path);
      } else {
        ctx.lineWidth = 1.6;
        ctx.stroke(s.path);
      }
    }

    // Crisp tactical gold fill/stroke
    for (const s of shapes) {
      ctx.globalAlpha = s.opacity;
      if (s.mode === 'stroke') {
        ctx.strokeStyle = color;
        ctx.lineWidth = s.strokeWidth;
        ctx.stroke(s.path);
      } else {
        ctx.fillStyle = color;
        ctx.fill(s.path, s.mode === 'evenodd' ? 'evenodd' : 'nonzero');
      }
    }
    ctx.restore();
  }

  STAMP_CACHE.set(key, canvas);
  return canvas;
}

/**
 * Draws a cached HiDPI tactical class decal centered horizontally at (cx, bottomY - size / 2).
 */
export function drawCanvasTacticalDecal(
  ctx: CanvasRenderingContext2D,
  decalId: TacticalDecalId,
  cx: number,
  bottomY: number,
  size: number,
  color = '#f0a938'
): void {
  const stamp = getDecalStamp(decalId, color);
  ctx.drawImage(stamp, cx - size / 2, bottomY - size, size, size);
}
