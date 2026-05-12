export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}

export function formatGallons(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return '-';
  return new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(Math.round(x));
}

export function formatTimeShort(d) {
  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function formatDateTime(d) {
  return new Intl.DateTimeFormat('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}


