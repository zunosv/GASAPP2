import { isPavimentosCustomer } from './reportParser.js';

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function dateISO(d) {
  return d.toISOString().slice(0, 10);
}

function daysBetweenInclusive(from, to) {
  const a = startOfDay(from);
  const b = startOfDay(to);
  const ms = b.getTime() - a.getTime();
  const days = Math.floor(ms / 86400000);
  return Math.max(1, days + 1);
}

export function computeAverages({ rows, from, to, selectedShifts, avgMode, excludePavimentos }) {
  const filtered = [];
  const daysSet = new Set();
  const pav = { matchCount: 0, totalGallons: 0 };

  for (const r of rows) {
    if (from && r.fecha < from) continue;
    if (to && r.fecha > to) continue;
    if (selectedShifts && selectedShifts.size) {
      if (r.turno == null) continue;
      if (!selectedShifts.has(r.turno)) continue;
    }

    filtered.push(r);
    daysSet.add(r.fechaISO);

    if (isPavimentosCustomer(r.nombreNorm)) {
      pav.matchCount++;
      pav.totalGallons += r.galones;
    }
  }

  let daysUsed = 0;
  if (avgMode === 'calendarDays') {
    if (from && to) daysUsed = daysBetweenInclusive(from, to);
    else if (filtered.length) {
      const min = filtered.reduce((a, x) => (x.fecha < a ? x.fecha : a), filtered[0].fecha);
      const max = filtered.reduce((a, x) => (x.fecha > a ? x.fecha : a), filtered[0].fecha);
      daysUsed = daysBetweenInclusive(min, max);
    } else {
      daysUsed = 0;
    }
  } else {
    daysUsed = daysSet.size;
  }
  if (daysUsed <= 0) daysUsed = 1;

  const byFuel = {
    REGULAR: { totalGallons: 0, totalAmount: 0, avgGallonsPerDay: 0, avgAmountPerDay: 0, daysUsed },
    SUPER: { totalGallons: 0, totalAmount: 0, avgGallonsPerDay: 0, avgAmountPerDay: 0, daysUsed },
    DIESEL: { totalGallons: 0, totalAmount: 0, avgGallonsPerDay: 0, avgAmountPerDay: 0, daysUsed },
  };

  // Per weekday averages (0=Sunday..6=Saturday) across the filtered dataset.
  // Used for "pronostico hoy" by day-of-week in index.html.
  const byWeekday = {
    0: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    1: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    2: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    3: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    4: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    5: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    6: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
  };
  const weekdayDaySets = {
    0: new Set(),
    1: new Set(),
    2: new Set(),
    3: new Set(),
    4: new Set(),
    5: new Set(),
    6: new Set(),
  };

  const byShift = {
    REGULAR: { 1: 0, 2: 0, 3: 0, total: 0 },
    SUPER: { 1: 0, 2: 0, 3: 0, total: 0 },
    DIESEL: { 1: 0, 2: 0, 3: 0, total: 0 },
  };

  const byShiftAvg = {
    REGULAR: { 1: 0, 2: 0, 3: 0, total: 0 },
    SUPER: { 1: 0, 2: 0, 3: 0, total: 0 },
    DIESEL: { 1: 0, 2: 0, 3: 0, total: 0 },
  };

  let dieselNormalGallons = 0;
  let dieselNormalAmount = 0;

  const dieselNormalByShift = { 1: 0, 2: 0, 3: 0, total: 0 };
  const dieselNormalByShiftAvg = { 1: 0, 2: 0, 3: 0, total: 0 };

  const dieselNormalByWeekday = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

  for (const r of filtered) {
    const f = (r.combustible || '').toUpperCase();
    if (!(f in byFuel)) continue;
    byFuel[f].totalGallons += r.galones;
    byFuel[f].totalAmount += r.totalDetalle;

    if (r.turno != null && (r.turno === 1 || r.turno === 2 || r.turno === 3)) {
      byShift[f][r.turno] += r.galones;
      byShift[f].total += r.galones;
    }

    const wd = r.fecha.getDay();
    if (wd in byWeekday) {
      if (!(f in byWeekday[wd])) byWeekday[wd][f] = 0;
      byWeekday[wd][f] += r.galones;
      weekdayDaySets[wd].add(r.fechaISO);
    }

    if (f === 'DIESEL') {
      if (excludePavimentos && isPavimentosCustomer(r.nombreNorm)) {
        // skip for diesel normal
      } else {
        dieselNormalGallons += r.galones;
        dieselNormalAmount += r.totalDetalle;

        if (r.turno != null && (r.turno === 1 || r.turno === 2 || r.turno === 3)) {
          dieselNormalByShift[r.turno] += r.galones;
          dieselNormalByShift.total += r.galones;
        }

        const wd = r.fecha.getDay();
        if (wd in dieselNormalByWeekday) {
          dieselNormalByWeekday[wd] += r.galones;
        }
      }
    }
  }

  for (const f of Object.keys(byFuel)) {
    byFuel[f].avgGallonsPerDay = byFuel[f].totalGallons / daysUsed;
    byFuel[f].avgAmountPerDay = byFuel[f].totalAmount / daysUsed;

    byShiftAvg[f][1] = (byShift[f][1] || 0) / daysUsed;
    byShiftAvg[f][2] = (byShift[f][2] || 0) / daysUsed;
    byShiftAvg[f][3] = (byShift[f][3] || 0) / daysUsed;
    byShiftAvg[f].total = (byShift[f].total || 0) / daysUsed;
  }

  const dieselNormal = {
    totalGallons: dieselNormalGallons,
    totalAmount: dieselNormalAmount,
    avgGallonsPerDay: dieselNormalGallons / daysUsed,
    avgAmountPerDay: dieselNormalAmount / daysUsed,
    daysUsed,
  };

  dieselNormalByShiftAvg[1] = dieselNormalByShift[1] / daysUsed;
  dieselNormalByShiftAvg[2] = dieselNormalByShift[2] / daysUsed;
  dieselNormalByShiftAvg[3] = dieselNormalByShift[3] / daysUsed;
  dieselNormalByShiftAvg.total = dieselNormalByShift.total / daysUsed;

  const byWeekdayAvg = {
    0: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    1: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    2: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    3: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    4: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    5: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
    6: { REGULAR: 0, SUPER: 0, DIESEL: 0 },
  };
  const weekdayDayCounts = {
    0: weekdayDaySets[0].size,
    1: weekdayDaySets[1].size,
    2: weekdayDaySets[2].size,
    3: weekdayDaySets[3].size,
    4: weekdayDaySets[4].size,
    5: weekdayDaySets[5].size,
    6: weekdayDaySets[6].size,
  };
  for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
    const denom = Math.max(1, weekdayDayCounts[wd] || 0);
    byWeekdayAvg[wd].REGULAR = (byWeekday[wd].REGULAR || 0) / denom;
    byWeekdayAvg[wd].SUPER = (byWeekday[wd].SUPER || 0) / denom;
    byWeekdayAvg[wd].DIESEL = (byWeekday[wd].DIESEL || 0) / denom;
  }

  const dieselNormalByWeekdayAvg = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  for (const wd of [0, 1, 2, 3, 4, 5, 6]) {
    const denom = Math.max(1, weekdayDayCounts[wd] || 0);
    dieselNormalByWeekdayAvg[wd] = (dieselNormalByWeekday[wd] || 0) / denom;
  }

  return {
    filteredRows: filtered.length,
    daysUsed,
    avgMode,
    excludePavimentos,
    byFuel,
    byShift,
    byShiftAvg,
    byWeekdayAvg,
    weekdayDayCounts,
    dieselNormal,
    dieselNormalByShiftAvg,
    dieselNormalByWeekdayAvg,
    pavimentos: pav,
  };
}


