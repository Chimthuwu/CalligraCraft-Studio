export const DOCUMENT_WIDTH = 1600;
export const DOCUMENT_HEIGHT = 1200;

// Committed artwork is immutable between document edits, so cache the fully
// composited scene for each stroke-array/effect combination.
const sceneCache = new WeakMap();

function boundsFor(points) {
  if (!points?.length) return { minX: 0, minY: 0, maxX: DOCUMENT_WIDTH, maxY: DOCUMENT_HEIGHT };
  return points.reduce((b, p) => ({
    minX: Math.min(b.minX, p.x), minY: Math.min(b.minY, p.y),
    maxX: Math.max(b.maxX, p.x), maxY: Math.max(b.maxY, p.y),
  }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
}

function colourAt(stops, progress) {
  const ordered = [...stops].sort((a, b) => a.position - b.position);
  const t = Math.max(0, Math.min(1, progress));
  let left = ordered[0];
  let right = ordered[ordered.length - 1];
  for (let i = 1; i < ordered.length; i += 1) {
    if (t <= ordered[i].position) { left = ordered[i - 1]; right = ordered[i]; break; }
  }
  const span = right.position - left.position;
  const mix = span <= 0 ? 0 : Math.max(0, Math.min(1, (t - left.position) / span));
  const a = left.color.match(/[a-f0-9]{2}/gi)?.map((v) => parseInt(v, 16)) || [0, 0, 0];
  const b = right.color.match(/[a-f0-9]{2}/gi)?.map((v) => parseInt(v, 16)) || a;
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * mix).toString(16).padStart(2, '0')).join('');
}

function stampPath(ctx, stroke, pathGradientStops = null, nibGradientStops = null) {
  const points = stroke.points || [];
  if (!points.length) return;

  const size = stroke.brush?.size ?? 30;
  const angle = ((stroke.brush?.angle ?? 42) * Math.PI) / 180;
  const rawOpacity = stroke.brush?.opacity ?? 1;
  const opacity = rawOpacity > 1 ? rawOpacity / 100 : rawOpacity;
  const nibLength = size;
  const nibThickness = Math.max(2, size * 0.34);
  const spacing = Math.max(1.8, size * 0.11);

  const stamp = (point, progress = 0) => {
    const pressure = Math.max(0.15, Math.min(1.5, point.pressure || 1));
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(angle);
    ctx.globalAlpha = Math.max(0, Math.min(1, opacity)) * Math.min(1, pressure);
    if (pathGradientStops) ctx.fillStyle = colourAt(pathGradientStops, progress);
    else if (nibGradientStops) {
      const half = (nibThickness * pressure) / 2;
      const nibGradient = ctx.createLinearGradient(0, -half, 0, half);
      nibGradientStops.forEach((stop, index) => nibGradient.addColorStop(Math.max(0, Math.min(1, stop.position ?? index / Math.max(1, nibGradientStops.length - 1))), stop.color || '#fff'));
      ctx.fillStyle = nibGradient;
    }
    ctx.fillRect(-((nibLength * pressure) / 2), -((nibThickness * pressure) / 2), nibLength * pressure, nibThickness * pressure);
    ctx.restore();
  };

  if (!pathGradientStops) ctx.fillStyle = '#fff';
  if (points.length === 1) {
    stamp(points[0], 0);
    return;
  }

  const segmentLengths = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y));
  const totalLength = segmentLengths.reduce((sum, length) => sum + length, 0);
  let traversed = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const distance = segmentLengths[i - 1];
    const steps = Math.max(1, Math.ceil(distance / spacing));
    for (let s = i === 1 ? 0 : 1; s <= steps; s += 1) {
      const t = s / steps;
      stamp({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, pressure: (a.pressure || 1) + ((b.pressure || 1) - (a.pressure || 1)) * t }, totalLength > 0 ? (traversed + distance * t) / totalLength : 0);
    }
    traversed += distance;
  }
}

function makeGradient(ctx, stroke) {
  const gradient = stroke.gradient || { enabled: false };
  if (!gradient.enabled) return stroke.color || '#17191c';

  const stops = gradient.stops?.length ? gradient.stops : [
    { color: '#17191c', position: 0 },
    { color: '#17191c', position: 1 },
  ];
  const type = gradient.type || 'stroke';
  const points = stroke.points || [];
  const b = boundsFor(points);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const diagonal = Math.hypot(DOCUMENT_WIDTH, DOCUMENT_HEIGHT);

  let result;
  if (type === 'radial') {
    const radius = Math.max(80, Math.hypot(b.maxX - b.minX, b.maxY - b.minY) * 0.72);
    result = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  } else {
    let x1, y1, x2, y2;
    if (type === 'stroke' && points.length > 1) {
      const first = points[0];
      const last = points[points.length - 1];
      if (Math.hypot(last.x - first.x, last.y - first.y) > 4) {
        x1 = first.x; y1 = first.y; x2 = last.x; y2 = last.y;
      }
    }
    if (x1 === undefined) {
      const direction = type === 'nib'
        ? (((stroke.brush?.angle ?? 42) + 90) * Math.PI) / 180
        : ((gradient.angle ?? 0) * Math.PI) / 180;
      const extent = type === 'nib' ? Math.max(DOCUMENT_WIDTH, DOCUMENT_HEIGHT) * 0.72 : diagonal * 0.55;
      x1 = DOCUMENT_WIDTH / 2 - Math.cos(direction) * extent;
      y1 = DOCUMENT_HEIGHT / 2 - Math.sin(direction) * extent;
      x2 = DOCUMENT_WIDTH / 2 + Math.cos(direction) * extent;
      y2 = DOCUMENT_HEIGHT / 2 + Math.sin(direction) * extent;
    }
    result = ctx.createLinearGradient(x1, y1, x2, y2);
  }

  stops.forEach((stop, index) => {
    const fallbackPosition = stops.length <= 1 ? 0 : index / (stops.length - 1);
    result.addColorStop(Math.max(0, Math.min(1, stop.position ?? fallbackPosition)), stop.color || '#ffffff');
  });
  return result;
}

function makeStrokeLayer(stroke, reusableLayer = null) {
  const layer = reusableLayer || document.createElement('canvas');
  layer.width = DOCUMENT_WIDTH;
  layer.height = DOCUMENT_HEIGHT;
  const ctx = layer.getContext('2d');
  ctx.clearRect(0, 0, DOCUMENT_WIDTH, DOCUMENT_HEIGHT);
  const pathStops = stroke.gradient?.enabled && stroke.gradient.type === 'stroke' ? (stroke.gradient.stops || null) : null;
  const nibStops = stroke.gradient?.enabled && stroke.gradient.type === 'nib' ? (stroke.gradient.stops || null) : null;
  stampPath(ctx, stroke, pathStops, nibStops);

  if (stroke.tool !== 'eraser' && !pathStops && !nibStops) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = makeGradient(ctx, stroke);
    ctx.fillRect(0, 0, DOCUMENT_WIDTH, DOCUMENT_HEIGHT);
    ctx.restore();
  }
  return layer;
}

function renderOneStroke(targetCtx, stroke, reusableLayer) {
  if (!stroke.points?.length) return;
  const layer = makeStrokeLayer(stroke, reusableLayer);
  targetCtx.save();
  if (stroke.tool === 'eraser') targetCtx.globalCompositeOperation = 'destination-out';
  targetCtx.drawImage(layer, 0, 0);
  targetCtx.restore();
}

function buildInkLayer(strokes) {
  const layer = document.createElement('canvas');
  layer.width = DOCUMENT_WIDTH;
  layer.height = DOCUMENT_HEIGHT;
  const ctx = layer.getContext('2d');
  const reusableStrokeLayer = document.createElement('canvas');
  reusableStrokeLayer.width = DOCUMENT_WIDTH;
  reusableStrokeLayer.height = DOCUMENT_HEIGHT;
  strokes.forEach((stroke) => renderOneStroke(ctx, stroke, reusableStrokeLayer));
  return layer;
}

function paintOutline(ctx, inkLayer, outline) {
  const width = Math.max(1, Math.min(40, outline.width || 6));
  const expanded = document.createElement('canvas');
  expanded.width = DOCUMENT_WIDTH;
  expanded.height = DOCUMENT_HEIGHT;
  const expandedCtx = expanded.getContext('2d');
  const steps = Math.max(16, Math.min(48, Math.ceil(width * 2)));
  for (let i = 0; i < steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    expandedCtx.drawImage(inkLayer, Math.cos(angle) * width, Math.sin(angle) * width);
  }
  expandedCtx.globalCompositeOperation = 'source-in';
  expandedCtx.fillStyle = outline.color || '#ffffff';
  expandedCtx.fillRect(0, 0, DOCUMENT_WIDTH, DOCUMENT_HEIGHT);
  ctx.drawImage(expanded, 0, 0);
}

function effectKey(effects) {
  const outline = effects?.outline;
  return outline?.enabled ? `outline:${outline.color}:${outline.width}` : 'outline:off';
}

function getCommittedScene(strokes, effects) {
  const key = effectKey(effects);
  const cached = sceneCache.get(strokes);
  if (cached?.key === key) return cached.scene;

  const inkLayer = buildInkLayer(strokes);
  const scene = document.createElement('canvas');
  scene.width = DOCUMENT_WIDTH;
  scene.height = DOCUMENT_HEIGHT;
  const ctx = scene.getContext('2d');
  if (effects?.outline?.enabled) paintOutline(ctx, inkLayer, effects.outline);
  ctx.drawImage(inkLayer, 0, 0);
  sceneCache.set(strokes, { key, scene });
  return scene;
}

let previewLayer = null;

function getPreviewLayer() {
  if (!previewLayer) {
    previewLayer = document.createElement('canvas');
    previewLayer.width = DOCUMENT_WIDTH;
    previewLayer.height = DOCUMENT_HEIGHT;
  }
  return previewLayer;
}

export function renderScene(canvas, strokes, activeStroke, effects) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, DOCUMENT_WIDTH, DOCUMENT_HEIGHT);
  const committedScene = getCommittedScene(strokes, effects);
  ctx.drawImage(committedScene, 0, 0);

  if (!activeStroke?.points?.length) return;
  const activeLayer = makeStrokeLayer(activeStroke, getPreviewLayer());
  if (activeStroke.tool === 'eraser') {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(activeLayer, 0, 0);
    ctx.restore();
    return;
  }
  if (effects?.outline?.enabled) paintOutline(ctx, activeLayer, effects.outline);
  ctx.drawImage(activeLayer, 0, 0);
}

export function exportPng(canvas) {
  return new Promise((resolve, reject) => {
    if (!canvas) return reject(new Error('Canvas is unavailable.'));
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG export failed.'));
    }, 'image/png');
  });
}