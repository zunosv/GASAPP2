import { clamp, formatGallons, formatTimeShort, formatDateTime, round1 } from './modules/format.js';
import { getCurrentShift, getShiftLabel, SHIFT_HOURS, normalizeWeightsPercent } from './modules/shifts.js';
import { loadState, saveState, resetState, clearHistory, exportStateJson } from './modules/storage.js';
import { computeProjection, buildProjectionSeries } from './modules/projection.js';
import { drawChart } from './modules/chart.js';
import { pushAlert } from './modules/ui.js';

const FUEL_KEYS = ['regular', 'super', 'diesel'];

const el = {
  clock: document.getElementById('clock'),
  today: document.getElementById('today'),
  shiftName: document.getElementById('shiftName'),
  forecastSource: document.getElementById('forecastSource'),
  btnExportPdf: document.getElementById('btnExportPdf'),
  btnExportPdfMobile: document.getElementById('btnExportPdfMobile'),
  btnExportJson: document.getElementById('btnExportJson'),
  btnExportJsonMobile: document.getElementById('btnExportJsonMobile'),
  btnReset: document.getElementById('btnReset'),
  btnClearHistory: document.getElementById('btnClearHistory'),
  alerts: document.getElementById('alerts'),
  history: document.getElementById('history'),

  // Mobile nav
  hamburgerBtn: document.getElementById('hamburgerBtn'),
  mobileNav: document.getElementById('mobileNav'),
  mobileNavOverlay: document.getElementById('mobileNavOverlay'),
  mobileNavClose: document.getElementById('mobileNavClose'),

  forecast: {
    regular: {
      today: document.getElementById('f-today-regular'),
      t1: document.getElementById('f-t1-regular'),
      t2: document.getElementById('f-t2-regular'),
      t3: document.getElementById('f-t3-regular'),
    },
    super: {
      today: document.getElementById('f-today-super'),
      t1: document.getElementById('f-t1-super'),
      t2: document.getElementById('f-t2-super'),
      t3: document.getElementById('f-t3-super'),
    },
    diesel: {
      today: document.getElementById('f-today-diesel'),
      t1: document.getElementById('f-t1-diesel'),
      t2: document.getElementById('f-t2-diesel'),
      t3: document.getElementById('f-t3-diesel'),
    },
  },

  inv: {
    regular: document.getElementById('inv-regular'),
    super: document.getElementById('inv-super'),
    diesel: document.getElementById('inv-diesel'),
  },
  truck: {
    regular: document.getElementById('truck-regular'),
    super: document.getElementById('truck-super'),
    diesel: document.getElementById('truck-diesel'),
  },

  cap: {
    regular: document.getElementById('cap-regular'),
    super: document.getElementById('cap-super'),
    diesel: document.getElementById('cap-diesel'),
  },
  cur: {
    regular: document.getElementById('cur-regular'),
    super: document.getElementById('cur-super'),
    diesel: document.getElementById('cur-diesel'),
  },
  trk: {
    regular: document.getElementById('trk-regular'),
    super: document.getElementById('trk-super'),
    diesel: document.getElementById('trk-diesel'),
  },
  fill: {
    regular: document.getElementById('fill-regular'),
    super: document.getElementById('fill-super'),
    diesel: document.getElementById('fill-diesel'),
  },
  status: {
    regular: document.getElementById('status-regular'),
    super: document.getElementById('status-super'),
    diesel: document.getElementById('status-diesel'),
  },
  statusText: {
    regular: document.getElementById('statusText-regular'),
    super: document.getElementById('statusText-super'),
    diesel: document.getElementById('statusText-diesel'),
  },
  metrics: {
    regular: {
      space: document.getElementById('space-regular'),
      missing: document.getElementById('missing-regular'),
      rate: document.getElementById('rate-regular'),
      eta: document.getElementById('eta-regular'),
      clock: document.getElementById('clock-regular'),
    },
    super: {
      space: document.getElementById('space-super'),
      missing: document.getElementById('missing-super'),
      rate: document.getElementById('rate-super'),
      eta: document.getElementById('eta-super'),
      clock: document.getElementById('clock-super'),
    },
    diesel: {
      space: document.getElementById('space-diesel'),
      missing: document.getElementById('missing-diesel'),
      rate: document.getElementById('rate-diesel'),
      eta: document.getElementById('eta-diesel'),
      clock: document.getElementById('clock-diesel'),
    },
  },
  chart: {
    regular: document.getElementById('chart-regular'),
    super: document.getElementById('chart-super'),
    diesel: document.getElementById('chart-diesel'),
  },

  // Pavimentos
  paveGallons: document.getElementById('paveGallons'),
  btnRegisterPave: document.getElementById('btnRegisterPave'),
  paveTableBody: document.getElementById('paveTableBody'),
  dieselAfterEvents: document.getElementById('dieselAfterEvents'),

  // Weights
  w: {
    t1: document.getElementById('w-t1'),
    t2: document.getElementById('w-t2'),
    t3: document.getElementById('w-t3'),
  },
  weightsSum: document.getElementById('weightsSum'),
  btnSaveWeights: document.getElementById('btnSaveWeights'),
};

let state = loadState();

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function now() {
  return new Date();
}

function getShiftContext(d = now()) {
  const shift = getCurrentShift(d);
  const weights = state.shiftWeights;
  const weight = weights[shift];
  return { shift, weight, label: getShiftLabel(shift) };
}

function setStatus(fuelKey, kind, text) {
  const box = el.status[fuelKey];
  box.classList.remove('status--ok', 'status--warn', 'status--bad');
  if (kind) box.classList.add(`status--${kind}`);
  el.statusText[fuelKey].textContent = text;
}

function paintTankFill(fuelKey, current, capacity, accent) {
  const pct = capacity > 0 ? clamp((current / capacity) * 100, 0, 100) : 0;
  el.fill[fuelKey].style.height = `${pct}%`;
  el.fill[fuelKey].style.background = accent.fill;
  const glow = el.fill[fuelKey].parentElement.querySelector('.tank__glow');
  if (glow) glow.style.background = accent.glow;
}

function fuelAccent(fuelKey) {
  if (fuelKey === 'regular') {
    return {
      fill: 'linear-gradient(180deg, rgba(56,189,248,.92), rgba(56,189,248,.24))',
      glow: 'radial-gradient(60px 90px at 50% 85%, rgba(56,189,248,.15), transparent 60%)',
      line: 'rgba(56,189,248,.85)',
    };
  }
  if (fuelKey === 'super') {
    return {
      fill: 'linear-gradient(180deg, rgba(163,230,53,.92), rgba(163,230,53,.24))',
      glow: 'radial-gradient(60px 90px at 50% 85%, rgba(163,230,53,.15), transparent 60%)',
      line: 'rgba(163,230,53,.85)',
    };
  }
  return {
    fill: 'linear-gradient(180deg, rgba(251,146,60,.92), rgba(251,146,60,.24))',
    glow: 'radial-gradient(60px 90px at 50% 85%, rgba(251,146,60,.15), transparent 60%)',
    line: 'rgba(251,146,60,.88)',
  };
}

function parseNumberInput(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return n;
}

function readInputsIntoState({ commit = true } = {}) {
  const next = deepClone(state);
  for (const k of FUEL_KEYS) {
    const cap = next.tanks[k].capacity;
    const inv = parseNumberInput(el.inv[k].value, next.tanks[k].current);
    const truck = parseNumberInput(el.truck[k].value, next.trucks[k]);
    next.tanks[k].current = clamp(Math.round(inv), 0, cap);
    next.trucks[k] = clamp(Math.round(truck), 0, cap);
  }
  state = next;
  if (commit) saveState(state);
}

function renderShiftAndClock() {
  const d = now();
  const { label } = getShiftContext(d);
  el.shiftName.textContent = label;
  el.clock.textContent = formatTimeShort(d);

  if (el.today) {
    const weekday = new Intl.DateTimeFormat('es-MX', { weekday: 'long' }).format(d);
    const iso = d.toISOString().slice(0, 10);
    el.today.textContent = `${weekday} ${iso}`;
  }
}

function readPromediosForecast() {
  const key = 'gasolinera.promedios.result.v1';
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function getEffectiveDailyAvg(fuelKey, d = now()) {
  const p = readPromediosForecast();
  if (!p) return state.baseDailyAvg[fuelKey];
  try {
    const wd = d.getDay();
    if (p.byWeekdayAvg && p.weekdayDayCounts && (p.weekdayDayCounts[wd] || 0) > 0) {
      if (fuelKey === 'diesel' && p.filters && p.filters.excludePavimentos && p.dieselNormalByWeekdayAvg && Number.isFinite(p.dieselNormalByWeekdayAvg[wd])) {
        return p.dieselNormalByWeekdayAvg[wd];
      }
      const fuelUpperW = fuelKey === 'super' ? 'SUPER' : fuelKey.toUpperCase();
      const w = p.byWeekdayAvg[wd];
      if (w && Number.isFinite(w[fuelUpperW])) return w[fuelUpperW];
    }

    if (fuelKey === 'diesel' && p.dieselNormal && Number.isFinite(p.dieselNormal.avgGallonsPerDay)) {
      return p.dieselNormal.avgGallonsPerDay;
    }
    const fuelUpper = fuelKey === 'super' ? 'SUPER' : fuelKey.toUpperCase();
    const byFuel = p.byFuel && p.byFuel[fuelUpper];
    if (byFuel && Number.isFinite(byFuel.avgGallonsPerDay)) return byFuel.avgGallonsPerDay;
  } catch {
    // ignore
  }
  return state.baseDailyAvg[fuelKey];
}

function getEffectiveShiftGallonsPerDay(fuelKey, shiftKey, d = now()) {
  const p = readPromediosForecast();
  const daily = getEffectiveDailyAvg(fuelKey, d);
  const weights = state.shiftWeights;
  const weight = weights[shiftKey];
  if (!p) return daily * weight;

  try {
    const idx = shiftKey === 't1' ? 1 : shiftKey === 't2' ? 2 : 3;
    if (fuelKey === 'diesel' && p.filters && p.filters.excludePavimentos && p.dieselNormalByShiftAvg) {
      const dn = p.dieselNormalByShiftAvg;
      if (Number.isFinite(dn[idx])) {
        const sum = (dn[1] || 0) + (dn[2] || 0) + (dn[3] || 0);
        const factor = sum > 0 ? daily / sum : 1;
        return dn[idx] * factor;
      }
    }
    const fuelUpper = fuelKey === 'super' ? 'SUPER' : fuelKey.toUpperCase();
    const s = p.byShiftAvg && p.byShiftAvg[fuelUpper];
    if (s && Number.isFinite(s[idx])) {
      const sum = (s[1] || 0) + (s[2] || 0) + (s[3] || 0);
      const factor = sum > 0 ? daily / sum : 1;
      return s[idx] * factor;
    }
  } catch {
    // ignore
  }

  return daily * weight;
}

function renderForecast(d = now()) {
  const p = readPromediosForecast();
  const useBase = !p || !p.byFuel;

  if (el.forecastSource) {
    if (useBase) el.forecastSource.textContent = 'Base';
    else {
      const ts = p.ts ? new Date(p.ts) : null;
      const when = ts ? formatDateTime(ts) : 's/f';
      el.forecastSource.textContent = `${p.file || 'promedios'} | ${when}`;
    }
  }

  const base = state.baseDailyAvg;
  const weights = state.shiftWeights;

  for (const fuelKey of FUEL_KEYS) {
    const fuelUpper = fuelKey === 'super' ? 'SUPER' : fuelKey.toUpperCase();
    const byFuel = !useBase ? p.byFuel?.[fuelUpper] : null;
    const byShiftAvg = !useBase ? p.byShiftAvg?.[fuelUpper] : null;

    const avgToday = (() => {
      if (!useBase) {
        if (fuelKey === 'diesel' && p.dieselNormal && Number.isFinite(p.dieselNormal.avgGallonsPerDay)) {
          return getEffectiveDailyAvg(fuelKey, d);
        }
        if (byFuel && Number.isFinite(byFuel.avgGallonsPerDay)) return getEffectiveDailyAvg(fuelKey, d);
      }
      return getEffectiveDailyAvg(fuelKey, d);
    })();

    const dieselShift = (!useBase && fuelKey === 'diesel' && p?.filters?.excludePavimentos && p?.dieselNormalByShiftAvg)
      ? p.dieselNormalByShiftAvg
      : byShiftAvg;

    const t1 = (() => {
      if (dieselShift && Number.isFinite(dieselShift[1])) return dieselShift[1];
      return avgToday * weights.t1;
    })();
    const t2 = (() => {
      if (dieselShift && Number.isFinite(dieselShift[2])) return dieselShift[2];
      return avgToday * weights.t2;
    })();
    const t3 = (() => {
      if (dieselShift && Number.isFinite(dieselShift[3])) return dieselShift[3];
      return avgToday * weights.t3;
    })();

    const sum = t1 + t2 + t3;
    const factor = sum > 0 ? avgToday / sum : 1;
    const t1s = t1 * factor;
    const t2s = t2 * factor;
    const t3s = t3 * factor;

    if (el.forecast[fuelKey]) {
      el.forecast[fuelKey].today.textContent = formatGallons(Math.round(avgToday));
      el.forecast[fuelKey].t1.textContent = formatGallons(Math.round(t1s));
      el.forecast[fuelKey].t2.textContent = formatGallons(Math.round(t2s));
      el.forecast[fuelKey].t3.textContent = formatGallons(Math.round(t3s));
    }
  }
}

function computeAndRenderAll() {
  renderShiftAndClock();
  el.alerts.replaceChildren();

  const d = now();
  renderForecast(d);
  const shiftCtx = getShiftContext(d);

  for (const fuelKey of FUEL_KEYS) {
    const cap = state.tanks[fuelKey].capacity;
    const cur = state.tanks[fuelKey].current;
    const truck = state.trucks[fuelKey];
    const shiftGallonsPerDay = getEffectiveShiftGallonsPerDay(fuelKey, shiftCtx.shift, d);
    const hourlyRate = shiftGallonsPerDay / SHIFT_HOURS;

    el.cap[fuelKey].textContent = formatGallons(cap);
    el.cur[fuelKey].textContent = formatGallons(cur);
    el.trk[fuelKey].textContent = formatGallons(truck);

    const proj = computeProjection({ now: d, capacity: cap, current: cur, truck, hourlyRate });

    el.metrics[fuelKey].space.textContent = formatGallons(proj.spaceAvailable);
    el.metrics[fuelKey].missing.textContent = formatGallons(proj.gallonsToFree);
    el.metrics[fuelKey].rate.textContent = `${formatGallons(round1(proj.hourlyRate))}/h`;
    el.metrics[fuelKey].eta.textContent = proj.canUnloadNow ? '0 min' : proj.etaText;
    el.metrics[fuelKey].clock.textContent = proj.canUnloadNow ? 'Ahora' : proj.projectedClock;

    const accent = fuelAccent(fuelKey);
    paintTankFill(fuelKey, cur, cap, { fill: accent.fill, glow: accent.glow });

    if (proj.canUnloadNow) setStatus(fuelKey, 'ok', 'LISTO');
    else if (proj.gallonsToFree <= Math.max(150, truck * 0.08)) setStatus(fuelKey, 'warn', 'CASI');
    else setStatus(fuelKey, 'bad', 'NO CABE');

    if (truck > 0) {
      if (proj.canUnloadNow) {
        pushAlert(el.alerts, {
          kind: 'ok',
          title: `${fuelKey.toUpperCase()}: Puede descargar`,
          text: `Espacio ${formatGallons(proj.spaceAvailable)}. Hora: Ahora. (Turno: ${shiftCtx.label})`,
        });
      } else {
        pushAlert(el.alerts, {
          kind: proj.gallonsToFree <= Math.max(150, truck * 0.08) ? 'warn' : 'bad',
          title: `${fuelKey.toUpperCase()}: Estimacion de descarga`,
          text: `Faltan ${formatGallons(proj.gallonsToFree)}. Velocidad ${formatGallons(round1(proj.hourlyRate))}/h. ETA: ${proj.etaText}. Hora: ${proj.projectedClock}.`,
        });
      }
    }

    const series = buildProjectionSeries({
      now: d,
      capacity: cap,
      current: cur,
      truck,
      hourlyRate,
      horizonHours: 24,
      stepMinutes: 30,
    });
    drawChart(el.chart[fuelKey], { series, capacity: cap, threshold: proj.targetInventory, accent: accent.line });
  }

  renderPavimentos();
  renderHistory();
}

function renderPavimentos() {
  el.dieselAfterEvents.textContent = formatGallons(state.tanks.diesel.current);

  const events = state.pavimentosEvents;
  el.paveTableBody.replaceChildren();

  if (!events.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'muted';
    td.textContent = 'Sin eventos';
    tr.appendChild(td);
    el.paveTableBody.appendChild(tr);
    return;
  }

  for (const ev of events.slice().reverse()) {
    const tr = document.createElement('tr');

    const td1 = document.createElement('td');
    td1.textContent = formatDateTime(new Date(ev.ts));
    tr.appendChild(td1);

    const td2 = document.createElement('td');
    td2.className = 'mono';
    td2.textContent = formatGallons(ev.gallons);
    tr.appendChild(td2);

    const td3 = document.createElement('td');
    td3.textContent = ev.note || 'Evento extraordinario';
    tr.appendChild(td3);

    const td4 = document.createElement('td');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'linkBtn';
    btn.innerHTML = '<i class="fa-solid fa-trash-can"></i> Eliminar';
    btn.addEventListener('click', () => {
      const cap = state.tanks.diesel.capacity;
      const next = deepClone(state);
      next.pavimentosEvents = next.pavimentosEvents.filter((x) => x.id !== ev.id);
      next.tanks.diesel.current = clamp(next.tanks.diesel.current + ev.gallons, 0, cap);
      next.history.unshift({
        ts: Date.now(),
        type: 'pavimentos.delete',
        detail: `Se elimino evento Pavimentos de ${ev.gallons} gls (se devolvio al tanque Diesel)`,
      });
      next.history = next.history.slice(0, 80);
      state = next;
      saveState(state);
      computeAndRenderAll();
    });
    td4.appendChild(btn);
    tr.appendChild(td4);

    el.paveTableBody.appendChild(tr);
  }
}

function renderHistory() {
  const items = state.history;
  el.history.replaceChildren();

  const box1 = document.createElement('div');
  box1.className = 'history__box';
  box1.innerHTML = `
    <div class="history__title"><i class="fa-solid fa-chart-simple" style="color:var(--muted2)"></i> Consumos base (gls/dia)</div>
    <div class="history__text">Diesel normal excluye eventos Pavimentos.</div>
    <ul class="history__list">
      <li><span class="mono">Regular:</span> ${formatGallons(state.baseDailyAvg.regular)}</li>
      <li><span class="mono">Super:</span> ${formatGallons(state.baseDailyAvg.super)}</li>
      <li><span class="mono">Diesel:</span> ${formatGallons(state.baseDailyAvg.diesel)}</li>
    </ul>
  `;
  el.history.appendChild(box1);

  const box2 = document.createElement('div');
  box2.className = 'history__box';
  const w = state.shiftWeights;
  box2.innerHTML = `
    <div class="history__title"><i class="fa-solid fa-sliders" style="color:var(--muted2)"></i> Reparto por turno</div>
    <div class="history__text">Afecta la velocidad por hora del turno actual. Debe sumar 100%.</div>
    <ul class="history__list">
      <li><span class="mono">Turno 1:</span> ${(w.t1 * 100).toFixed(0)}%</li>
      <li><span class="mono">Turno 2:</span> ${(w.t2 * 100).toFixed(0)}%</li>
      <li><span class="mono">Turno 3:</span> ${(w.t3 * 100).toFixed(0)}%</li>
    </ul>
  `;
  el.history.appendChild(box2);

  const box3 = document.createElement('div');
  box3.className = 'history__box';
  const list = document.createElement('ul');
  list.className = 'history__list';
  const recent = items.slice(0, 10);
  box3.appendChild(Object.assign(document.createElement('div'), { className: 'history__title', innerHTML: '<i class="fa-solid fa-clock-rotate-left" style="color:var(--muted2)"></i> Acciones recientes' }));
  if (!recent.length) {
    const p = document.createElement('div');
    p.className = 'history__text muted';
    p.textContent = 'Sin acciones recientes.';
    box3.appendChild(p);
  } else {
    box3.appendChild(Object.assign(document.createElement('div'), { className: 'history__text', textContent: 'Cambios y eventos guardados localmente.' }));
    for (const h of recent) {
      const li = document.createElement('li');
      li.textContent = `${formatDateTime(new Date(h.ts))} | ${h.detail}`;
      list.appendChild(li);
    }
    box3.appendChild(list);
  }
  el.history.appendChild(box3);
}

function initInputs() {
  for (const k of FUEL_KEYS) {
    el.inv[k].value = String(state.tanks[k].current);
    el.truck[k].value = String(state.trucks[k]);

    el.inv[k].addEventListener('input', () => {
      readInputsIntoState({ commit: true });
      el.inv[k].value = String(state.tanks[k].current);
      state.history.unshift({ ts: Date.now(), type: `inv.${k}`, detail: `Inventario ${k} actualizado a ${state.tanks[k].current} gls` });
      state.history = state.history.slice(0, 80);
      saveState(state);
      computeAndRenderAll();
    });
    el.truck[k].addEventListener('input', () => {
      readInputsIntoState({ commit: true });
      el.truck[k].value = String(state.trucks[k]);
      state.history.unshift({ ts: Date.now(), type: `truck.${k}`, detail: `Pipa ${k} actualizada a ${state.trucks[k]} gls` });
      state.history = state.history.slice(0, 80);
      saveState(state);
      computeAndRenderAll();
    });
  }

  for (const btn of Array.from(document.querySelectorAll('[data-sim]'))) {
    btn.addEventListener('click', () => {
      const fuelKey = btn.getAttribute('data-sim');
      const hours = parseNumberInput(btn.getAttribute('data-hours'), 0);
      if (!FUEL_KEYS.includes(fuelKey) || hours <= 0) return;
      const { shift, weight } = getShiftContext(now());
      const baseDaily = state.baseDailyAvg[fuelKey];
      const hourlyRate = (baseDaily * weight) / SHIFT_HOURS;
      const consumption = Math.round(hourlyRate * hours);

      const cap = state.tanks[fuelKey].capacity;
      const next = deepClone(state);
      next.tanks[fuelKey].current = clamp(next.tanks[fuelKey].current - consumption, 0, cap);
      next.history.unshift({
        ts: Date.now(),
        type: `sim.${fuelKey}`,
        detail: `Simulacion: -${consumption} gls en ${fuelKey} (${hours}h, ${getShiftLabel(shift)})`,
      });
      next.history = next.history.slice(0, 80);
      state = next;
      saveState(state);
      el.inv[fuelKey].value = String(state.tanks[fuelKey].current);
      computeAndRenderAll();
    });
  }

  el.w.t1.value = String(Math.round(state.shiftWeights.t1 * 100));
  el.w.t2.value = String(Math.round(state.shiftWeights.t2 * 100));
  el.w.t3.value = String(Math.round(state.shiftWeights.t3 * 100));
  renderWeightsSum();
  for (const k of ['t1', 't2', 't3']) el.w[k].addEventListener('input', () => renderWeightsSum());

  el.btnSaveWeights.addEventListener('click', () => {
    const raw = {
      t1: parseNumberInput(el.w.t1.value, 0),
      t2: parseNumberInput(el.w.t2.value, 0),
      t3: parseNumberInput(el.w.t3.value, 0),
    };
    const normalized = normalizeWeightsPercent(raw);
    if (!normalized.ok) {
      pushAlert(el.alerts, { kind: 'bad', title: 'Ajustes por turno invalidos', text: normalized.reason });
      return;
    }
    const next = deepClone(state);
    next.shiftWeights = normalized.weights;
    next.history.unshift({
      ts: Date.now(),
      type: 'weights.update',
      detail: `Reparto por turno actualizado: T1 ${raw.t1}%, T2 ${raw.t2}%, T3 ${raw.t3}%`,
    });
    next.history = next.history.slice(0, 80);
    state = next;
    saveState(state);
    computeAndRenderAll();
  });
}

function renderWeightsSum() {
  const a = parseNumberInput(el.w.t1.value, 0);
  const b = parseNumberInput(el.w.t2.value, 0);
  const c = parseNumberInput(el.w.t3.value, 0);
  el.weightsSum.textContent = `${a + b + c}%`;
}

// Mobile navigation
function initMobileNav() {
  function openNav() {
    el.mobileNav.classList.add('active');
    el.mobileNavOverlay.classList.add('active');
  }
  function closeNav() {
    el.mobileNav.classList.remove('active');
    el.mobileNavOverlay.classList.remove('active');
  }

  if (el.hamburgerBtn) el.hamburgerBtn.addEventListener('click', openNav);
  if (el.mobileNavClose) el.mobileNavClose.addEventListener('click', closeNav);
  if (el.mobileNavOverlay) el.mobileNavOverlay.addEventListener('click', closeNav);
}

function initButtons() {
  const doPdf = () => window.print();
  const doJson = () => exportStateJson(state);

  if (el.btnExportPdf) el.btnExportPdf.addEventListener('click', doPdf);
  if (el.btnExportPdfMobile) el.btnExportPdfMobile.addEventListener('click', doPdf);
  if (el.btnExportJson) el.btnExportJson.addEventListener('click', doJson);
  if (el.btnExportJsonMobile) el.btnExportJsonMobile.addEventListener('click', doJson);

  el.btnReset.addEventListener('click', () => {
    state = resetState();
    saveState(state);
    for (const k of FUEL_KEYS) {
      el.inv[k].value = String(state.tanks[k].current);
      el.truck[k].value = String(state.trucks[k]);
    }
    el.w.t1.value = String(Math.round(state.shiftWeights.t1 * 100));
    el.w.t2.value = String(Math.round(state.shiftWeights.t2 * 100));
    el.w.t3.value = String(Math.round(state.shiftWeights.t3 * 100));
    renderWeightsSum();
    computeAndRenderAll();
  });

  el.btnClearHistory.addEventListener('click', () => {
    state = clearHistory(state);
    saveState(state);
    computeAndRenderAll();
  });

  el.btnRegisterPave.addEventListener('click', () => {
    const gallons = Math.round(parseNumberInput(el.paveGallons.value, 0));
    if (!Number.isFinite(gallons) || gallons <= 0) {
      pushAlert(el.alerts, { kind: 'warn', title: 'Pavimentos', text: 'Ingresa galones validos (ej. 500 / 800 / 1000).' });
      return;
    }
    const cap = state.tanks.diesel.capacity;
    const next = deepClone(state);
    next.tanks.diesel.current = clamp(next.tanks.diesel.current - gallons, 0, cap);
    next.pavimentosEvents.push({
      id: (globalThis.crypto && globalThis.crypto.randomUUID) ? globalThis.crypto.randomUUID() : String(Date.now()),
      ts: Date.now(),
      gallons,
      note: 'Pavimentos',
    });
    next.pavimentosEvents = next.pavimentosEvents.slice(-200);
    next.history.unshift({
      ts: Date.now(),
      type: 'pavimentos.add',
      detail: `Evento Pavimentos: -${gallons} gls Diesel (inventario ahora ${next.tanks.diesel.current} gls)`,
    });
    next.history = next.history.slice(0, 80);
    state = next;
    saveState(state);

    el.paveGallons.value = '';
    el.inv.diesel.value = String(state.tanks.diesel.current);
    computeAndRenderAll();
  });
}

function initTimers() {
  setInterval(() => computeAndRenderAll(), 1000);
}

function main() {
  initMobileNav();
  initInputs();
  initButtons();
  computeAndRenderAll();
  initTimers();
}

main();
