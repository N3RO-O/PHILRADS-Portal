import type { ReportChart } from './types';

/** The light theme's chart colours: reports are printed on white. */
export const REPORT_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const INK = '#1f2328';
const SOFT = '#59636e';
const TRACK = '#eef0f3';
const FONT = '"Segoe UI", Roboto, Arial, sans-serif';
/** Drawn at twice the size, so it stays sharp when printed. */
const SCALE = 2;
const W = 900;

export interface ChartImage {
  dataUrl: string;
  bytes: Uint8Array;
  /** Size in CSS pixels (the image itself is twice as big). */
  width: number;
  height: number;
}

const whole = (n: number) => n.toLocaleString('en-PH');

/** Shortens text to fit a width, with an ellipsis. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function setup(height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = height * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, height);
  ctx.textBaseline = 'middle';
  return { canvas, ctx };
}

function pie(chart: ReportChart) {
  const items = chart.items;
  const total = items.reduce((t, it) => t + it.value, 0);
  const fmt = chart.format ?? whole;
  const rowH = 38;
  const height = Math.max(260, 40 + items.length * rowH);
  const { canvas, ctx } = setup(height);
  const cx = 140;
  const cy = height / 2;
  const R = 110;
  const r = 66;
  let a = -Math.PI / 2;
  items.forEach((it, i) => {
    if (!total || !it.value) return;
    const a1 = a + (it.value / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R, a, a1);
    ctx.arc(cx, cy, r, a1, a, true);
    ctx.closePath();
    ctx.fillStyle = it.color ?? REPORT_COLORS[i % REPORT_COLORS.length];
    ctx.fill();
    // A thin white gap between slices.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    a = a1;
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText(fmt(total), cx, cy - 6);
  ctx.fillStyle = SOFT;
  ctx.font = `14px ${FONT}`;
  ctx.fillText('in all', cx, cy + 20);

  const x0 = 300;
  const top = cy - (items.length * rowH) / 2 + rowH / 2;
  items.forEach((it, i) => {
    const y = top + i * rowH;
    ctx.fillStyle = it.color ?? REPORT_COLORS[i % REPORT_COLORS.length];
    ctx.fillRect(x0, y - 8, 16, 16);
    ctx.textAlign = 'right';
    ctx.font = `600 18px ${FONT}`;
    ctx.fillStyle = INK;
    const p = `${total ? Math.round((it.value / total) * 100) : 0}%`;
    ctx.fillText(p, W - 20, y);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = SOFT;
    const count = fmt(it.value);
    ctx.fillText(count, W - 90, y);
    const countW = ctx.measureText(count).width;
    ctx.textAlign = 'left';
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.fillText(fit(ctx, it.label, W - 110 - countW - (x0 + 28)), x0 + 28, y);
  });
  return canvas;
}

function bar(chart: ReportChart) {
  const items = chart.items;
  const fmt = chart.format ?? whole;
  const max = Math.max(1, ...items.map((it) => it.value));
  const rowH = 44;
  const height = 20 + items.length * rowH;
  const { canvas, ctx } = setup(height);
  const labelW = 300;
  const x0 = labelW + 20;
  const span = W - x0 - 120;
  items.forEach((it, i) => {
    const y = 10 + i * rowH + rowH / 2;
    ctx.textAlign = 'left';
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.fillText(fit(ctx, it.label, labelW), 0, y);
    ctx.fillStyle = TRACK;
    ctx.fillRect(x0, y - 9, span, 18);
    ctx.fillStyle = it.color ?? REPORT_COLORS[items.length <= 8 ? i % REPORT_COLORS.length : 0];
    ctx.fillRect(x0, y - 9, Math.max(2, (it.value / max) * span), 18);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = INK;
    ctx.fillText(fmt(it.value), x0 + span + 12, y);
  });
  return canvas;
}

function column(chart: ReportChart) {
  const items = chart.items;
  const fmt = chart.format ?? whole;
  const max = Math.max(1, ...items.map((it) => it.value));
  const height = 320;
  const { canvas, ctx } = setup(height);
  const base = height - 56;
  const top = 34;
  const slot = W / Math.max(1, items.length);
  const bw = Math.min(56, slot * 0.66);
  // Too many to label each: label every few.
  const every = Math.ceil(items.length / 16);
  items.forEach((it, i) => {
    const x = i * slot + slot / 2;
    const h = (it.value / max) * (base - top);
    ctx.fillStyle = REPORT_COLORS[0];
    ctx.fillRect(x - bw / 2, base - h, bw, Math.max(h, it.value ? 2 : 0));
    ctx.textAlign = 'center';
    if (items.length <= 24 && it.value) {
      ctx.font = `600 14px ${FONT}`;
      ctx.fillStyle = INK;
      ctx.fillText(fmt(it.value), x, base - h - 12);
    }
    if (i % every === 0) {
      ctx.font = `14px ${FONT}`;
      ctx.fillStyle = SOFT;
      const [a, b] = it.label.split('\n');
      ctx.fillText(fit(ctx, a, slot * every - 4), x, base + 18);
      if (b) ctx.fillText(b, x, base + 38);
    }
  });
  ctx.strokeStyle = '#c9ced4';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, base + 0.5);
  ctx.lineTo(W, base + 0.5);
  ctx.stroke();
  return canvas;
}

/** Draws a report chart as a PNG picture, for Word and for printing. */
export function chartImage(chart: ReportChart): ChartImage {
  const canvas = chart.kind === 'pie' ? pie(chart) : chart.kind === 'bar' ? bar(chart) : column(chart);
  const dataUrl = canvas.toDataURL('image/png');
  const bin = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { dataUrl, bytes, width: canvas.width / SCALE, height: canvas.height / SCALE };
}
