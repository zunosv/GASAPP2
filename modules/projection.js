import { clamp } from './format.js';

function msFromHours(hours) {
  return hours * 60 * 60 * 1000;
}

function formatEta(hours) {
  if (!Number.isFinite(hours) || hours < 0) return '-';
  const totalMin = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h <= 0) return `${m} min`;
  return `${h} h ${m} min`;
}

function formatClock(d) {
  return new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit' }).format(d);
}

// Core: compute when inventory will be low enough to fit the truck.
// Note: requirement uses the hourly rate of the current shift for the estimate.
export function computeProjection({ now, capacity, current, truck, hourlyRate }) {
  const cap = Number(capacity) || 0;
  const cur = clamp(Number(current) || 0, 0, cap);
  const trk = clamp(Number(truck) || 0, 0, cap);
  const rate = Math.max(0, Number(hourlyRate) || 0);

  const spaceAvailable = Math.max(0, cap - cur);
  const gallonsToFree = Math.max(0, trk - spaceAvailable);
  const targetInventory = Math.max(0, cap - trk);

  const canUnloadNow = trk <= 0 ? true : gallonsToFree <= 0;
  if (canUnloadNow) {
    return {
      canUnloadNow,
      spaceAvailable,
      gallonsToFree: 0,
      hourlyRate: rate,
      etaHours: 0,
      etaText: '0 min',
      projectedAt: now,
      projectedClock: formatClock(now),
      targetInventory,
    };
  }

  const needed = Math.max(0, cur - targetInventory);
  if (rate <= 0) {
    return {
      canUnloadNow: false,
      spaceAvailable,
      gallonsToFree,
      hourlyRate: rate,
      etaHours: Infinity,
      etaText: 'Sin tasa',
      projectedAt: null,
      projectedClock: '-',
      targetInventory,
    };
  }

  const etaHours = needed / rate;
  const projectedAt = new Date(now.getTime() + msFromHours(etaHours));
  return {
    canUnloadNow: false,
    spaceAvailable,
    gallonsToFree,
    hourlyRate: rate,
    etaHours,
    etaText: formatEta(etaHours),
    projectedAt,
    projectedClock: formatClock(projectedAt),
    targetInventory,
  };
}

export function buildProjectionSeries({ now, capacity, current, truck, hourlyRate, horizonHours = 24, stepMinutes = 30 }) {
  const cap = Number(capacity) || 0;
  const cur = clamp(Number(current) || 0, 0, cap);
  const trk = clamp(Number(truck) || 0, 0, cap);
  const rate = Math.max(0, Number(hourlyRate) || 0);
  const targetInventory = Math.max(0, cap - trk);

  const points = [];
  const steps = Math.max(1, Math.round((horizonHours * 60) / stepMinutes));
  for (let i = 0; i <= steps; i++) {
    const minutes = i * stepMinutes;
    const hours = minutes / 60;
    const inv = clamp(cur - rate * hours, 0, cap);
    points.push({ tHours: hours, inventory: inv });
  }
  return { points, targetInventory, capacity: cap };
}


