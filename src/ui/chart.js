// A small canvas chart: lines, one shaded worst-to-best range, and horizontal danger lines.
// Values are °C; ticks are placed at round numbers in the display unit.

const COLORS = { grid: '#22384c', text: '#8fa6ba', band: '#ff7a45', range: 'rgba(159, 211, 255, 0.16)' };
const PAD = { left: 52, right: 14, top: 14, bottom: 30 };
const TICK_STEPS = [1, 2, 5, 10, 20, 50];

/**
 * hours: length of the window.  range: {worst, best} arrays of hour boundaries (hours + 1 values) or null.
 * lines: [{values, color, width, dash}] where values has hours + 1 (boundaries) or hours (per hour) entries.
 * bands: [{c, label}] horizontal danger lines.
 */
export function drawChart(canvas, { hours, range, lines, bands, unit, hourLabel }) {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);
  ctx.font = '13px "Barlow Semi Condensed", system-ui, sans-serif';

  const all = [...(range ? [...range.worst, ...range.best] : []), ...lines.flatMap(l => l.values), ...bands.map(b => b.c)];
  const yMin = Math.floor(Math.min(...all) - 2);
  const yMax = Math.ceil(Math.max(...all) + 2);
  const x = h => PAD.left + (h / hours) * (width - PAD.left - PAD.right);
  const y = c => PAD.top + (1 - (c - yMin) / (yMax - yMin)) * (height - PAD.top - PAD.bottom);
  const xs = values => values.map((c, i) => [x(values.length > hours ? i : i + 0.5), y(c)]);

  drawGrid(ctx, { x, y, hours, yMin, yMax, width, height, unit, hourLabel });
  drawBands(ctx, { x, y, hours, bands });
  if (range) drawRange(ctx, range, x, y);
  for (const l of lines) {
    ctx.strokeStyle = l.color;
    ctx.lineWidth = l.width ?? 2;
    ctx.setLineDash(l.dash ?? []);
    stroke(ctx, xs(l.values));
  }
  ctx.setLineDash([]);
}

function drawGrid(ctx, { x, y, hours, yMin, yMax, width, height, unit, hourLabel }) {
  const toDisp = c => (unit === 'F' ? (c * 9) / 5 + 32 : c);
  const toC = v => (unit === 'F' ? ((v - 32) * 5) / 9 : v);
  const [lo, hi] = [toDisp(yMin), toDisp(yMax)];
  const step = TICK_STEPS.find(s => (hi - lo) / s <= 7) ?? 50;
  ctx.strokeStyle = COLORS.grid;
  ctx.fillStyle = COLORS.text;
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    stroke(ctx, [[x(0), y(toC(v))], [width - PAD.right, y(toC(v))]]);
    ctx.fillText(`${v}°${unit}`, PAD.left - 6, y(toC(v)) + 4);
  }
  const every = width < 520 ? 36 : 12; // fewer time labels on phones, or they run together
  for (let h = 0; h <= hours; h += every) {
    ctx.textAlign = h === 0 ? 'left' : h === hours ? 'right' : 'center';
    ctx.fillText(hourLabel(h), x(h), height - 10);
  }
}

function drawBands(ctx, { x, y, hours, bands }) {
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = COLORS.band;
  ctx.fillStyle = COLORS.band;
  ctx.textAlign = 'right';
  ctx.lineWidth = 1;
  let lastLabelY = -Infinity;
  for (const band of [...bands].sort((a, b) => b.c - a.c)) {
    ctx.globalAlpha = 0.55;
    stroke(ctx, [[x(0), y(band.c)], [x(hours), y(band.c)]]);
    ctx.globalAlpha = 0.95;
    const labelY = Math.max(y(band.c) - 4, lastLabelY + 13); // keep close lines' labels apart
    ctx.fillText(band.label, x(hours) - 4, labelY);
    lastLabelY = labelY;
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function drawRange(ctx, { worst, best }, x, y) {
  ctx.fillStyle = COLORS.range;
  ctx.beginPath();
  best.forEach((c, h) => ctx.lineTo(x(h), y(c)));
  [...worst].reverse().forEach((c, i) => ctx.lineTo(x(worst.length - 1 - i), y(c)));
  ctx.closePath();
  ctx.fill();
}

function stroke(ctx, points) {
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
}
