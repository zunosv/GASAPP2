const KEY = 'gasolinera.prediccion.v1';

const DEFAULT_STATE = {
  version: 1,
  baseDailyAvg: {
    // gls/dia (promedios historicos reales)
    diesel: 2960,
    super: 3491,
    regular: 2587,
  },
  tanks: {
    regular: { capacity: 10000, current: 0 },
    super: { capacity: 10000, current: 0 },
    diesel: { capacity: 10000, current: 0 },
  },
  trucks: {
    regular: 0,
    super: 0,
    diesel: 0,
  },
  // Default distribution: Turno 2 > Turno 1 > Turno 3 (sum = 1.0)
  shiftWeights: { t1: 0.35, t2: 0.5, t3: 0.15 },
  // Extraordinary Diesel events (Pavimentos). Must NOT affect baseDailyAvg.
  pavimentosEvents: [],
  // Human log of actions
  history: [],
};

function deepClone(obj) {
  // State is plain data; JSON clone is enough and widely supported.
  return JSON.parse(JSON.stringify(obj));
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return deepClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);

    // Minimal hardening + defaulting
    const st = { ...deepClone(DEFAULT_STATE), ...parsed };
    st.tanks = { ...deepClone(DEFAULT_STATE.tanks), ...(parsed.tanks || {}) };
    st.trucks = { ...deepClone(DEFAULT_STATE.trucks), ...(parsed.trucks || {}) };
    st.baseDailyAvg = { ...deepClone(DEFAULT_STATE.baseDailyAvg), ...(parsed.baseDailyAvg || {}) };
    st.shiftWeights = { ...deepClone(DEFAULT_STATE.shiftWeights), ...(parsed.shiftWeights || {}) };
    st.pavimentosEvents = Array.isArray(parsed.pavimentosEvents) ? parsed.pavimentosEvents : [];
    st.history = Array.isArray(parsed.history) ? parsed.history : [];

    for (const k of ['regular', 'super', 'diesel']) {
      const cap = Number(st.tanks[k]?.capacity) || 10000;
      st.tanks[k] = st.tanks[k] || { capacity: cap, current: 0 };
      st.tanks[k].capacity = cap;
      st.tanks[k].current = Math.max(0, Math.min(cap, Math.round(Number(st.tanks[k].current) || 0)));
      st.trucks[k] = Math.max(0, Math.min(cap, Math.round(Number(st.trucks[k]) || 0)));
    }

    return st;
  } catch {
    return deepClone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function resetState() {
  const st = deepClone(DEFAULT_STATE);
  st.history.unshift({ ts: Date.now(), type: 'reset', detail: 'Se restablecio el estado a valores por defecto.' });
  return st;
}

export function clearHistory(state) {
  const st = deepClone(state);
  st.history = [{ ts: Date.now(), type: 'history.clear', detail: 'Se borro el historial local.' }];
  st.pavimentosEvents = [];
  return st;
}

export function exportStateJson(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gasolinera_prediccion_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}


