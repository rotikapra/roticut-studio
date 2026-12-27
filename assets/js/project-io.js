/* =====================================================================
   project-io.js — save/open on server + import/export of .rcproj files
   ===================================================================== */
import { store } from './state.js';
import { renderBin, runtime } from './media.js';
import * as api from './api-client.js';

/* Blob URLs are not serializable: we only save the media metadata +
   the serverSrc, if any (uploaded to the server). */
export function serializable(project) {
  const p = JSON.parse(JSON.stringify(project, (k, v) => (k === '_file' ? undefined : v)));
  // replace the blob src with serverSrc if present
  for (const m of p.media) {
    if (m.serverSrc) m.src = m.serverSrc;
    else if (String(m.src).startsWith('blob:')) m.src = '';
  }
  return p;
}

/* ---------- save/open on server ---------- */
export async function serverSave(toast) {
  try {
    const res = await api.saveProject(serializable(store.project));
    if (res.ok) { store.project.id = res.id; toast('Project saved on the server', 'ok'); }
    else toast('Save rejected by the server', 'err');
  } catch (e) {
    toast('Server unavailable — use "Export project" for a local file', 'err');
  }
}

export async function serverOpen(toast) {
  let list;
  try { const r = await api.listProjects(); list = r.projects || []; }
  catch (_) { return toast('Server unavailable for "Open"', 'err'); }
  if (!list.length) return toast('No projects saved on the server');
  showChooser(list, async (id) => {
    try {
      const r = await api.loadProject(id);
      if (r.ok && r.project) { adoptProject(r.project); toast('Project loaded', 'ok'); }
    } catch (_) { toast('Loading failed', 'err'); }
  });
}

/* ---------- .rcproj file ---------- */
export function exportProjectFile() {
  const data = JSON.stringify(serializable(store.project), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (store.project.name || 'project').replace(/[^\w\-]+/g, '_') + '.rcproj';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function importProjectFile(file, toast) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const project = JSON.parse(reader.result);
      if (!project.tracks) throw new Error('invalid format');
      adoptProject(project);
      const missing = project.media.filter(m => !m.src || String(m.src).startsWith('blob:')).length;
      toast(missing ? `Project imported — ${missing} media to relink (re-import the files)` : 'Project imported', missing ? 'warn' : 'ok');
    } catch (e) { toast('Invalid project file', 'err'); }
  };
  reader.readAsText(file);
}

/* ---------- helper ---------- */
function adoptProject(project) {
  // relink media with an http src (serverSrc) by creating the runtime elements
  store.load(project);
  for (const m of project.media) {
    if (m.src && !String(m.src).startsWith('blob:')) {
      if (m.kind === 'image') {
        const img = new Image(); img.src = m.src; runtime.set(m.id, { element: img, thumb: m.src });
      } else {
        const el = document.createElement(m.kind === 'audio' ? 'audio' : 'video');
        el.src = m.src; el.muted = true; el.crossOrigin = 'anonymous'; el.preload = 'auto';
        runtime.set(m.id, { element: el });
      }
    }
  }
  document.getElementById('projName').textContent = project.name || 'Project';
  renderBin();
  store.emit('load');
}

/* best-effort upload of media to the server (for server-side export) */
export async function uploadAllMedia() {
  for (const m of store.project.media) {
    if (m.serverSrc || !m._file) continue;
    try {
      const r = await api.uploadMedia(m._file);
      if (r.ok) m.serverSrc = r.path;
    } catch (_) { /* host without upload: wasm will be used */ }
  }
}

/* mini chooser overlay for "Open" */
function showChooser(list, onPick) {
  const ov = document.createElement('div');
  ov.className = 'modal';
  ov.innerHTML = `<div class="modal-card"><h3>Open project</h3>
    <div id="chooserList" style="max-height:300px;overflow:auto;display:flex;flex-direction:column;gap:6px"></div>
    <div class="modal-actions"><button data-x="c">Close</button></div></div>`;
  const cl = ov.querySelector('#chooserList');
  list.forEach(p => {
    const b = document.createElement('button');
    b.className = 'bin-item';
    b.style.textAlign = 'left';
    b.innerHTML = `<div class="bin-meta"><div class="bin-name">${esc(p.name)}</div><div class="bin-sub">${esc(p.updated || '')}</div></div>`;
    b.onclick = () => { document.body.removeChild(ov); onPick(p.id); };
    cl.appendChild(b);
  });
  ov.querySelector('[data-x="c"]').onclick = () => document.body.removeChild(ov);
  document.body.appendChild(ov);
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
