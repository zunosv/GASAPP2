// Parser for the station report exported as HTML but saved with .xls extension.

export function parseReportHtml(htmlText) {
  const doc = new DOMParser().parseFromString(String(htmlText || ''), 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  if (!tables.length) {
    throw new Error('No se encontraron tablas en el archivo (esperado: reporte exportado como HTML).');
  }

  // Find the data table by header names.
  let dataTable = null;
  let headers = null;
  for (const t of tables) {
    const ths = Array.from(t.querySelectorAll('tr th')).map((x) => norm(x.textContent));
    const hasFuel = ths.some((x) => x === 'tipo de combustible');
    const hasGallons = ths.some((x) => x === 'galones');
    const hasDate = ths.some((x) => x === 'fecha');
    if (hasFuel && hasGallons && hasDate) {
      dataTable = t;
      headers = ths;
      break;
    }
  }
  if (!dataTable) {
    throw new Error('No se detecto la tabla de datos (se buscan columnas: Fecha, Tipo de Combustible, Galones).');
  }

  const headerCells = Array.from(dataTable.querySelectorAll('tr th')).map((x) => clean(x.textContent));
  const columns = headerCells;
  const idx = indexMap(columns);

  const required = ['Fecha', 'Turno', 'Nombre', 'Tipo de Combustible', 'Galones', 'Total detalle'];
  for (const r of required) {
    if (!(r in idx)) {
      // Some reports might call it differently. We keep strict for now.
      throw new Error(`Falta columna requerida: ${r}. Columnas detectadas: ${columns.join(', ')}`);
    }
  }

  const rows = [];
  const trs = Array.from(dataTable.querySelectorAll('tr')).slice(1);
  for (const tr of trs) {
    const tds = Array.from(tr.querySelectorAll('td'));
    if (!tds.length) continue;

    const fechaRaw = clean(tds[idx['Fecha']]?.textContent);
    const turnoRaw = clean(tds[idx['Turno']]?.textContent);
    const nombre = clean(tds[idx['Nombre']]?.textContent);
    const comb = clean(tds[idx['Tipo de Combustible']]?.textContent).toUpperCase();
    const galRaw = clean(tds[idx['Galones']]?.textContent);
    const amtRaw = clean(tds[idx['Total detalle']]?.textContent);

    if (!fechaRaw) continue;
    const fecha = parseDate(fechaRaw);
    if (!fecha) continue;

    const turno = Number(turnoRaw);
    const galones = parseNumber(galRaw);
    const totalDetalle = parseNumber(amtRaw);

    if (!Number.isFinite(galones)) continue;

    rows.push({
      fecha,
      fechaISO: fecha.toISOString().slice(0, 10),
      turno: Number.isFinite(turno) ? turno : null,
      nombre: nombre || '-',
      nombreNorm: normalizeCustomerName(nombre || ''),
      combustible: comb || '-',
      galones,
      totalDetalle: Number.isFinite(totalDetalle) ? totalDetalle : 0,
    });
  }

  // Meta
  let minDate = null;
  let maxDate = null;
  const days = new Set();
  for (const r of rows) {
    const d = r.fecha;
    if (!minDate || d < minDate) minDate = d;
    if (!maxDate || d > maxDate) maxDate = d;
    days.add(r.fechaISO);
  }

  return {
    columns,
    rows,
    meta: {
      minDate,
      maxDate,
      daysCount: days.size,
    },
  };
}

export function normalizeCustomerName(name) {
  return clean(name)
    .toUpperCase()
    .replace(/[\.,]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isPavimentosCustomer(nameOrNorm) {
  // Canonical match: remove everything except A-Z/0-9.
  const canon = canonicalizeCustomer(nameOrNorm);
  const target = canonicalizeCustomer('CONSTRUCCIONES Y PAVIMENTOS ESPECIALES S.A. DE C.V.');
  return canon === target;
}

function canonicalizeCustomer(name) {
  return normalizeCustomerName(name).replace(/[^A-Z0-9]/g, '');
}

function indexMap(columns) {
  const map = {};
  for (let i = 0; i < columns.length; i++) {
    map[columns[i]] = i;
  }
  return map;
}

function parseDate(s) {
  // Expected: YYYY-MM-DD HH:MM:SS
  const t = clean(s);
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T00:00:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseNumber(s) {
  const t = clean(s).replace(/,/g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

function clean(s) {
  return String(s == null ? '' : s)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(s) {
  return clean(s).toLowerCase();
}


