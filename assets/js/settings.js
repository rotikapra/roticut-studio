/* =====================================================================
   settings.js — persistent application settings (localStorage).
   *Sequence* settings (fps, resolution, sample rate) live in the
   project; app preferences (engine/render and proxy) live here.
   ===================================================================== */

const KEY = 'rc-settings-v1';
const DEFAULTS = {
  defaultEngine: 'auto',   // auto | server | wasm
  serverBase: '',          // backend base URL (empty = same origin)
  proxyWidth: 640,         // default proxy width
};

let cur = load();
function load() {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; }
  catch (_) { return { ...DEFAULTS }; }
}

export function getSettings() { return cur; }
export function saveSettings(patch) {
  cur = { ...cur, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (_) {}
  return cur;
}

/* base URL for backend calls (no trailing slash) */
export function serverBase() { return (cur.serverBase || '').replace(/\/+$/, ''); }
