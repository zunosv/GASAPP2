// Shift model (local time):
// Turno 1: 05:00 - 13:00
// Turno 2: 13:00 - 21:00
// Turno 3: 21:00 - 05:00 (crosses midnight)

export const SHIFT_HOURS = 8;

export function getCurrentShift(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 13) return 't1';
  if (h >= 13 && h < 21) return 't2';
  return 't3';
}

export function getShiftLabel(shiftKey) {
  if (shiftKey === 't1') return 'Turno 1 (05:00-13:00)';
  if (shiftKey === 't2') return 'Turno 2 (13:00-21:00)';
  return 'Turno 3 (21:00-05:00)';
}

export function normalizeWeightsPercent(raw) {
  const t1 = Number(raw.t1);
  const t2 = Number(raw.t2);
  const t3 = Number(raw.t3);
  if (![t1, t2, t3].every((x) => Number.isFinite(x))) {
    return { ok: false, reason: 'Los porcentajes deben ser numericos.' };
  }
  if ([t1, t2, t3].some((x) => x <= 0)) {
    return { ok: false, reason: 'Cada turno debe ser mayor a 0%.' };
  }
  const sum = t1 + t2 + t3;
  if (sum !== 100) {
    return { ok: false, reason: `La suma debe ser 100%. Actualmente: ${sum}%.` };
  }
  return { ok: true, weights: { t1: t1 / 100, t2: t2 / 100, t3: t3 / 100 } };
}


