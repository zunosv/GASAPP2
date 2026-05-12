function clear(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function rgbaWithAlpha(input, alpha) {
  // Accepts rgba(r,g,b,a) or rgb(r,g,b). Falls back to a neutral accent.
  const s = String(input || 'rgba(59,224,255,0.85)');
  const m = s.match(/rgba?\((\s*\d+\s*),(\s*\d+\s*),(\s*\d+\s*)(?:,\s*([\d.]+)\s*)?\)/i);
  if (!m) return `rgba(59,224,255,${alpha})`;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function drawChart(canvas, { series, capacity, threshold, accent }) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  clear(ctx, w, h);

  const pad = 14;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;

  const pts = series.points;
  if (!pts.length) return;

  const maxX = pts[pts.length - 1].tHours;
  const maxY = Math.max(1, capacity || series.capacity || 1);

  // Grid
  ctx.save();
  ctx.translate(0.5, 0.5);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,.08)';
  for (let i = 0; i <= 4; i++) {
    const y = pad + (innerH * i) / 4;
    line(ctx, pad, y, pad + innerW, y);
  }
  for (let i = 0; i <= 6; i++) {
    const x = pad + (innerW * i) / 6;
    line(ctx, x, pad, x, pad + innerH);
  }
  ctx.restore();

  // Threshold line (target inventory)
  if (Number.isFinite(threshold)) {
    const yThr = pad + innerH * (1 - threshold / maxY);
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 1;
    line(ctx, pad, yThr, pad + innerW, yThr);
    ctx.restore();
  }

  // Area
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const x = pad + innerW * (p.tHours / maxX);
    const y = pad + innerH * (1 - p.inventory / maxY);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineTo(pad + innerW, pad + innerH);
  ctx.lineTo(pad, pad + innerH);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, pad, 0, pad + innerH);
  g.addColorStop(0, rgbaWithAlpha(accent || 'rgba(59,224,255,0.85)', 0.18));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  // Line
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const x = pad + innerW * (p.tHours / maxX);
    const y = pad + innerH * (1 - p.inventory / maxY);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = accent || 'rgba(59,224,255,.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Caption
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
  ctx.fillText('0h', pad, h - 6);
  ctx.fillText(`${maxX}h`, w - pad - 22, h - 6);
  ctx.restore();
}


