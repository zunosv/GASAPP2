import { formatGallons, formatTimeShort } from './modules/format.js';
import { parseReportHtml } from './modules/reportParser.js';
import { computeAverages } from './modules/averages.js';
import { downloadText } from './modules/download.js';

const DEFAULT_REPO_FILE = 'RESUMEN_TRANSACCIONES_DETALLE_PISTA.xls';

const el = {
  clock: document.getElementById('clock'),
  btnLoadRepo: document.getElementById('btnLoadRepo'),
  btnClear: document.getElementById('btnClear'),
  fileInput: document.getElementById('fileInput'),
  fileName: document.getElementById('fileName'),
  rowCount: document.getElementById('rowCount'),
  dateRange: document.getElementById('dateRange'),
  daysCount: document.getElementById('daysCount'),
  loadStatus: document.getElementById('loadStatus'),
  loadUrl: document.getElementById('loadUrl'),
  columnsDetected: document.getElementById('columnsDetected'),
  pavimentosMatches: document.getElementById('pavimentosMatches'),
  preview: document.getElementById('preview'),

  fromDate: document.getElementById('fromDate'),
  toDate: document.getElementById('toDate'),
  shiftChecks: document.getElementById('shiftChecks'),
  excludePavimentos: document.getElementById('excludePavimentos'),
  avgSalesDays: document.getElementById('avgOnlyDaysWithSales'),
  avgCalendarDays: document.getElementById('avgCalendarDays'),
  btnApply: document.getElementById('btnApply'),
  btnExportCsv: document.getElementById('btnExportCsv'),
  btnExportJson: document.getElementById('btnExportJson'),

  summaryGrid: document.getElementById('summaryGrid'),
  byShiftBody: document.getElementById('byShiftBody'),
};

const LS_KEY = 'gasolinera.promedios.v1';
const LS_RESULT_KEY = 'gasolinera.promedios.result.v1';

let rawRows = [];
let meta = null;
let lastResult = null;

function setLoadStatus(text, url) {
  if (el.loadStatus) el.loadStatus.textContent = text || '-';
  if (el.loadUrl) el.loadUrl.textContent = url || '-';
}

function now() {
  return new Date();
}

function tickClock() {
  el.clock.textContent = formatTimeShort(now());
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function savePrefs(prefs) {
  localStorage.setItem(LS_KEY, JSON.stringify(prefs));
}

function getSelectedShifts() {
  const checks = Array.from(el.shiftChecks.querySelectorAll('input[type="checkbox"]'));
  const out = new Set();
  for (const c of checks) {
    if (c.checked) out.add(Number(c.value));
  }
  return out;
}

function setHeaderState({ fileName, rowCount, minDate, maxDate, daysCount }) {
  el.fileName.textContent = fileName || '-';
  el.rowCount.textContent = rowCount == null ? '-' : String(rowCount);
  if (minDate && maxDate) {
    const fmt = (d) => d.toISOString().slice(0, 10);
    el.dateRange.textContent = `${fmt(minDate)} a ${fmt(maxDate)}`;
    el.daysCount.textContent = String(daysCount ?? '-');
  } else {
    el.dateRange.textContent = '-';
    el.daysCount.textContent = '-';
  }
}

function renderPreview(rows) {
  const head = rows.slice(0, 20);
  const lines = [];
  lines.push(`Preview (primeros ${head.length} registros):`);
  for (const r of head) {
    lines.push(
      `${r.fechaISO} | turno ${r.turno} | ${r.combustible} | gls ${r.galones} | nombre: ${r.nombre}`
    );
  }
  el.preview.textContent = lines.join('\n');
}

function setFilterDates(minDate, maxDate) {
  el.fromDate.value = minDate ? minDate.toISOString().slice(0, 10) : '';
  el.toDate.value = maxDate ? maxDate.toISOString().slice(0, 10) : '';
}

function getFilterDates() {
  const from = el.fromDate.value ? new Date(`${el.fromDate.value}T00:00:00`) : null;
  const to = el.toDate.value ? new Date(`${el.toDate.value}T23:59:59`) : null;
  return { from, to };
}

function apply() {
  if (!rawRows.length) return;
  const { from, to } = getFilterDates();
  const selectedShifts = getSelectedShifts();
  const excludePav = el.excludePavimentos.checked;
  const avgMode = el.avgCalendarDays.checked ? 'calendarDays' : 'salesDays';

  const result = computeAverages({
    rows: rawRows,
    from,
    to,
    selectedShifts,
    avgMode,
    excludePavimentos: excludePav,
  });

  lastResult = result;
  renderSummary(result);
  renderByShift(result);
  el.pavimentosMatches.textContent = String(result.pavimentos.matchCount);

  // Persist last computed result so index.html can use it as forecast source.
  try {
    const payload = {
      ts: Date.now(),
      file: el.fileName.textContent,
      filters: {
        fromDate: el.fromDate.value || null,
        toDate: el.toDate.value || null,
        shifts: Array.from(selectedShifts),
        excludePavimentos: excludePav,
        avgMode,
      },
      daysUsed: result.daysUsed,
      byFuel: result.byFuel,
      byShiftAvg: result.byShiftAvg,
      byWeekdayAvg: result.byWeekdayAvg,
      weekdayDayCounts: result.weekdayDayCounts,
      dieselNormal: result.dieselNormal,
      dieselNormalByShiftAvg: result.dieselNormalByShiftAvg,
      dieselNormalByWeekdayAvg: result.dieselNormalByWeekdayAvg,
    };
    localStorage.setItem(LS_RESULT_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  savePrefs({
    fromDate: el.fromDate.value || null,
    toDate: el.toDate.value || null,
    shifts: Array.from(selectedShifts),
    excludePavimentos: excludePav,
    avgMode,
  });
}

function renderSummary(result) {
  el.summaryGrid.replaceChildren();
  const fuels = ['REGULAR', 'SUPER', 'DIESEL'];

  for (const f of fuels) {
    const st = result.byFuel[f] || {
      totalGallons: 0,
      avgGallonsPerDay: 0,
      daysUsed: 0,
      totalAmount: 0,
      avgAmountPerDay: 0,
    };

    const card = document.createElement('div');
    card.className = 'summaryCard';

    const top = document.createElement('div');
    top.className = 'summaryTop';
    const fuel = document.createElement('div');
    fuel.className = 'summaryFuel';
    fuel.textContent = f;
    const tag = document.createElement('div');
    tag.className = 'summaryTag mono';
    tag.textContent = `${st.daysUsed} dias`;
    top.appendChild(fuel);
    top.appendChild(tag);
    card.appendChild(top);

    const rows = document.createElement('div');
    rows.className = 'summaryRows';
    rows.appendChild(summaryRow('Total (gls)', formatGallons(st.totalGallons)));
    rows.appendChild(summaryRow('Promedio (gls/dia)', formatGallons(Math.round(st.avgGallonsPerDay))));
    rows.appendChild(summaryRow('Total ($)', st.totalAmount.toFixed(2)));
    rows.appendChild(summaryRow('Promedio ($/dia)', st.avgAmountPerDay.toFixed(2)));
    card.appendChild(rows);

    if (f === 'DIESEL') {
      const p = document.createElement('div');
      p.className = 'note';
      p.style.marginTop = '10px';
      p.textContent = `Diesel normal (excl. Pavimentos): ${formatGallons(Math.round(result.dieselNormal.avgGallonsPerDay))} gls/dia | Diesel total: ${formatGallons(Math.round(st.avgGallonsPerDay))} gls/dia`;
      card.appendChild(p);
    }

    el.summaryGrid.appendChild(card);
  }
}

function summaryRow(k, v) {
  const box = document.createElement('div');
  box.className = 'srow';
  const kk = document.createElement('div');
  kk.className = 'srow__k';
  kk.textContent = k;
  const vv = document.createElement('div');
  vv.className = 'srow__v mono';
  vv.textContent = v;
  box.appendChild(kk);
  box.appendChild(vv);
  return box;
}

function renderByShift(result) {
  const fuels = ['REGULAR', 'SUPER', 'DIESEL'];
  el.byShiftBody.replaceChildren();

  for (const f of fuels) {
    const s = result.byShiftAvg?.[f] || { 1: 0, 2: 0, 3: 0, total: 0 };
    const tr = document.createElement('tr');
    tr.appendChild(tdText(f));
    tr.appendChild(tdMono(formatGallons(Math.round(s[1] || 0))));
    tr.appendChild(tdMono(formatGallons(Math.round(s[2] || 0))));
    tr.appendChild(tdMono(formatGallons(Math.round(s[3] || 0))));
    tr.appendChild(tdMono(formatGallons(Math.round(s.total || 0))));
    el.byShiftBody.appendChild(tr);
  }
}

function tdText(t) {
  const td = document.createElement('td');
  td.textContent = t;
  return td;
}

function tdMono(t) {
  const td = document.createElement('td');
  td.className = 'mono';
  td.textContent = t;
  return td;
}

async function loadFromRepo() {
  const url = new URL(DEFAULT_REPO_FILE, window.location.href).toString();
  setLoadStatus('Descargando archivo desde GitHub Pages...', url);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`No se pudo cargar ${DEFAULT_REPO_FILE}`);
  const text = await res.text();
  return { name: DEFAULT_REPO_FILE, text };
}

async function loadFromFile(file) {
  const text = await file.text();
  return { name: file.name, text };
}

function setColumnsDetected(cols) {
  el.columnsDetected.textContent = cols.join(', ');
}

function clearAll() {
  rawRows = [];
  meta = null;
  lastResult = null;
  setHeaderState({ fileName: '-', rowCount: '-', minDate: null, maxDate: null, daysCount: '-' });
  el.columnsDetected.textContent = '-';
  el.pavimentosMatches.textContent = '-';
  el.preview.textContent = 'Cargar archivo para ver preview...';
  el.summaryGrid.replaceChildren();
  el.byShiftBody.innerHTML = '<tr><td colspan="5" class="muted">Cargar archivo para ver resultados</td></tr>';
  setLoadStatus('Listo.', '-');
}

function exportCsv() {
  if (!lastResult) return;
  const rows = [];
  rows.push(['combustible', 'total_gls', 'avg_gls_dia', 'total_usd', 'avg_usd_dia', 'dias_usados'].join(','));
  for (const f of ['REGULAR', 'SUPER', 'DIESEL']) {
    const st = lastResult.byFuel[f];
    rows.push([f, st.totalGallons, st.avgGallonsPerDay.toFixed(2), st.totalAmount.toFixed(2), st.avgAmountPerDay.toFixed(2), st.daysUsed].join(','));
  }

  rows.push('');
  rows.push(['promedios_por_turno_gls_dia'].join(','));
  rows.push(['combustible', 't1', 't2', 't3', 'total', 'dias_usados'].join(','));
  for (const f of ['REGULAR', 'SUPER', 'DIESEL']) {
    const s = lastResult.byShiftAvg?.[f] || { 1: 0, 2: 0, 3: 0, total: 0 };
    rows.push([f, s[1].toFixed(2), s[2].toFixed(2), s[3].toFixed(2), s.total.toFixed(2), lastResult.daysUsed].join(','));
  }

  rows.push('');
  rows.push(['diesel_normal_avg_gls_dia', lastResult.dieselNormal.avgGallonsPerDay.toFixed(2)].join(','));
  rows.push(['pavimentos_galones', lastResult.pavimentos.totalGallons.toFixed(2)].join(','));
  downloadText('promedios_ventas.csv', rows.join('\n'), 'text/csv');
}

function exportJson() {
  if (!lastResult) return;
  downloadText('promedios_ventas.json', JSON.stringify(lastResult, null, 2), 'application/json');
}

function applyPrefsIfAny() {
  const prefs = loadPrefs();
  if (!prefs) return;
  if (prefs.fromDate) el.fromDate.value = prefs.fromDate;
  if (prefs.toDate) el.toDate.value = prefs.toDate;
  if (Array.isArray(prefs.shifts)) {
    const set = new Set(prefs.shifts.map((x) => Number(x)));
    for (const c of Array.from(el.shiftChecks.querySelectorAll('input[type="checkbox"]'))) {
      c.checked = set.has(Number(c.value));
    }
  }
  if (typeof prefs.excludePavimentos === 'boolean') el.excludePavimentos.checked = prefs.excludePavimentos;
  if (prefs.avgMode === 'calendarDays') el.avgCalendarDays.checked = true;
  if (prefs.avgMode === 'salesDays') el.avgSalesDays.checked = true;
}

async function parseAndSet({ name, text }) {
  setLoadStatus('Parseando tabla (puede tardar si el archivo es grande)...', new URL(name, window.location.href).toString());
  const parsed = parseReportHtml(text);
  rawRows = parsed.rows;
  meta = parsed.meta;

  setColumnsDetected(parsed.columns);
  renderPreview(rawRows);

  setHeaderState({
    fileName: name,
    rowCount: rawRows.length,
    minDate: meta.minDate,
    maxDate: meta.maxDate,
    daysCount: meta.daysCount,
  });

  // Initialize date filters to file min/max only on first load.
  if (!el.fromDate.value && !el.toDate.value) {
    setFilterDates(meta.minDate, meta.maxDate);
  }

  apply();
  setLoadStatus('Carga completa.', new URL(name, window.location.href).toString());
}

function main() {
  tickClock();
  setInterval(tickClock, 1000);
  applyPrefsIfAny();

  el.btnLoadRepo.addEventListener('click', async () => {
    try {
      const f = await loadFromRepo();
      await parseAndSet(f);
    } catch (e) {
      const msg = String(e && e.message ? e.message : e);
      setLoadStatus(`Error al cargar: ${msg}`, new URL(DEFAULT_REPO_FILE, window.location.href).toString());
      el.preview.textContent = `Error: ${msg}\n\nCausas comunes en GitHub Pages:\n- El archivo no esta en la misma carpeta que promedios.html\n- El nombre no coincide exactamente (mayusculas/minusculas)\n- La publicacion no incluye ese archivo (no se hizo commit o no se desplego)\n\nURL intentada:\n${new URL(DEFAULT_REPO_FILE, window.location.href).toString()}`;
    }
  });

  el.fileInput.addEventListener('change', async () => {
    const file = el.fileInput.files && el.fileInput.files[0];
    if (!file) return;
    try {
      setLoadStatus('Leyendo archivo local...', file.name);
      const f = await loadFromFile(file);
      await parseAndSet(f);
    } catch (e) {
      const msg = String(e && e.message ? e.message : e);
      setLoadStatus(`Error al leer archivo local: ${msg}`, file.name);
      el.preview.textContent = `Error: ${msg}`;
    } finally {
      el.fileInput.value = '';
    }
  });

  el.btnApply.addEventListener('click', apply);
  el.btnClear.addEventListener('click', clearAll);
  el.btnExportCsv.addEventListener('click', exportCsv);
  el.btnExportJson.addEventListener('click', exportJson);

  clearAll();
}

main();


