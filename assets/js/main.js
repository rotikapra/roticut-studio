/* =====================================================================
   main.js — bootstrap and wiring of the whole interface
   ===================================================================== */
import { store, newProject } from './state.js';
import { importFiles, renderBin, createTitle, rehydrateFromBlob, rehydrateTitle, createNestFromTimeline, rehydrateSequence } from './media.js';
import { renderTimeline } from './timeline.js';
import { renderInspector, syncInspectorValues } from './inspector.js';
import { startLoop, play, pause, toggle, seek, stepFrame, gotoStart, gotoEnd } from './preview.js';
import * as io from './project-io.js';
import * as ix from './interchange.js';
import { runExport } from './export.js';
import * as api from './api-client.js';
import { audio } from './audio.js';
import { renderLibraries, initLibraryTabs } from './library.js';
import { saveProjectLocal, loadProjectLocal, clearProjectLocal, clearBlobs, getBlob } from './persist.js';
import { precisionLabel } from './webcodecs.js';
import { getSettings, saveSettings } from './settings.js';

/* ---------- toast ---------- */
const toastEl = document.getElementById('toast');
let toastTimer;
function toast(msg, kind = '') {
  toastEl.textContent = msg;
  toastEl.className = 'toast ' + kind;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.hidden = true, 3200);
}
window.__toast = toast;

/* ---------- reactive render ---------- */
store.on((reason) => {
  if (['clips', 'media', 'load', 'select', 'seek', 'speed'].includes(reason)) renderTimeline();
  if (['select', 'inspector', 'clips', 'load'].includes(reason)) renderInspector();
  if (['media', 'load'].includes(reason)) renderBin();
  if (reason === 'seek') syncInspectorValues();
});

/* ---------- local autosave (persists across refresh) ---------- */
let autosaveTimer;
store.on((reason) => {
  if (!['clips', 'media', 'inspector', 'load', 'touch', 'speed'].includes(reason)) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => saveProjectLocal(io.serializable(store.project)), 600);
});

/* ---------- theme ---------- */
const themeToggle = document.getElementById('themeToggle');
(function initTheme() {
  const saved = localStorage.getItem('rc-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  themeToggle.textContent = saved === 'dark' ? '🌙' : '☀️';
})();
themeToggle.addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  themeToggle.textContent = next === 'dark' ? '🌙' : '☀️';
  localStorage.setItem('rc-theme', next);
});

/* ---------- project name ---------- */
const projName = document.getElementById('projName');
projName.addEventListener('blur', () => { store.project.name = projName.textContent.trim() || 'Untitled project'; });
projName.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); projName.blur(); } });

/* ---------- top menu ---------- */
const fileInput = document.getElementById('fileInput');
const projInput = document.getElementById('projInput');

document.querySelector('.menu').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (!act) return;
  switch (act) {
    case 'new':
      if (store.project.media.length && !confirm('Create a new project? Unsaved changes will be lost.')) return;
      clearProjectLocal(); clearBlobs().catch(() => {});
      store.load(newProject()); projName.textContent = store.project.name; toast('New project'); break;
    case 'import': fileInput.click(); break;
    case 'title': createTitle(store.project); toast('Title created — drag it onto the timeline', 'ok'); break;
    case 'nest': createNestFromTimeline(store.project); break;
    case 'save': io.serverSave(toast); break;
    case 'open': io.serverOpen(toast); break;
    case 'projExport': projectExportChooser(); break;
    case 'projImport': projInput.click(); break;
    case 'settings': openSettings(); break;
    case 'export': openExportModal(); break;
  }
});

fileInput.addEventListener('change', async () => {
  if (!fileInput.files.length) return;
  toast('Importing…');
  await importFiles(fileInput.files);
  toast(`${fileInput.files.length} media imported`, 'ok');
  fileInput.value = '';
  io.uploadAllMedia().catch(() => {}); // best-effort upload in the background
});

projInput.addEventListener('change', () => {
  const f = projInput.files[0]; if (!f) return;
  const name = f.name.toLowerCase();
  if (name.endsWith('.fcpxml') || name.endsWith('.xml')) {
    const r = new FileReader();
    r.onload = () => { try { const p = ix.fromFCPXML(r.result); store.load(p); projName.textContent = p.name; renderBin(); toast('FCPXML imported', 'ok'); } catch (err) { toast('Invalid FCPXML', 'err'); } };
    r.readAsText(f);
  } else {
    io.importProjectFile(f, toast);
    setTimeout(() => projName.textContent = store.project.name, 200);
  }
  projInput.value = '';
});

/* drag & drop of system files onto the media bin */
const binList = document.getElementById('binList');
['dragover', 'dragenter'].forEach(ev => binList.addEventListener(ev, e => { e.preventDefault(); binList.classList.add('drag-over'); }));
['dragleave', 'dragend'].forEach(ev => binList.addEventListener(ev, () => binList.classList.remove('drag-over')));
binList.addEventListener('drop', async (e) => {
  binList.classList.remove('drag-over');
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  await importFiles(e.dataTransfer.files);
  toast('Media imported', 'ok');
  io.uploadAllMedia().catch(() => {});
});

/* ---------- project export (format choice) ---------- */
function projectExportChooser() {
  const ov = document.createElement('div');
  ov.className = 'modal';
  ov.innerHTML = `<div class="modal-card"><h3>Export project</h3>
    <p class="muted" style="margin-bottom:14px">Choose the exchange format.</p>
    <div style="display:flex;flex-direction:column;gap:8px">
      <button class="primary" data-f="rcproj">Native .rcproj (complete)</button>
      <button data-f="fcpxml">FCPXML (Final Cut)</button>
      <button data-f="edl">EDL CMX 3600</button>
    </div>
    <div class="modal-actions"><button data-f="x">Cancel</button></div></div>`;
  ov.addEventListener('click', (e) => {
    const f = e.target.dataset.f; if (!f) return;
    if (f === 'rcproj') io.exportProjectFile();
    else if (f === 'fcpxml') ix.download(ix.toFCPXML(), nameFor('fcpxml'), 'application/xml');
    else if (f === 'edl') ix.download(ix.toEDL(), nameFor('edl'), 'text/plain');
    if (f !== 'x' && f !== undefined) toast('Exported', 'ok');
    document.body.removeChild(ov);
  });
  document.body.appendChild(ov);
}
function nameFor(ext) { return (store.project.name || 'project').replace(/[^\w\-]+/g, '_') + '.' + ext; }

/* ---------- Settings ---------- */
function openSettings() {
  const s = getSettings();
  const p = store.project;
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  const ov = document.createElement('div');
  ov.className = 'modal';
  ov.innerHTML = `<div class="modal-card settings-card">
    <h3>Settings</h3>

    <div class="settings-sec">Sequence</div>
    <div class="row"><label>Frame rate</label>
      <select id="setFps">${[24,25,30,50,60].map(f => `<option value="${f}" ${p.fps===f?'selected':''}>${f} fps</option>`).join('')}</select></div>
    <div class="row"><label>Resolution</label>
      <select id="setRes">${resOptions(p)}</select></div>
    <div class="row"><label>Audio sample rate</label>
      <select id="setSr">${[44100,48000].map(r => `<option value="${r}" ${(p.sampleRate||48000)===r?'selected':''}>${r} Hz</option>`).join('')}</select></div>

    <div class="settings-sec">Render / Engine</div>
    <div class="row"><label>Default engine</label>
      <select id="setEngine">
        <option value="auto" ${s.defaultEngine==='auto'?'selected':''}>Automatic (server if present)</option>
        <option value="server" ${s.defaultEngine==='server'?'selected':''}>Server ffmpeg</option>
        <option value="wasm" ${s.defaultEngine==='wasm'?'selected':''}>Browser (MediaRecorder)</option>
      </select></div>
    <div class="row"><label>Server ffmpeg (URL)</label>
      <input type="text" id="setServer" placeholder="empty = same origin (e.g. https://example.com)" value="${escapeAttr(s.serverBase || '')}"></div>
    <div class="row"><label></label><button id="setVerify" class="mini">Verify server</button><span id="setVerifyOut" class="muted" style="margin-left:8px"></span></div>

    <div class="settings-sec">Proxy</div>
    <div class="row"><label>Proxy width</label>
      <select id="setProxy">${[480,640,854,960].map(w => `<option value="${w}" ${s.proxyWidth===w?'selected':''}>${w}px</option>`).join('')}</select></div>

    <div class="settings-sec">Appearance</div>
    <div class="row"><label>Theme</label>
      <select id="setTheme"><option value="dark" ${cur==='dark'?'selected':''}>Dark</option><option value="light" ${cur==='light'?'selected':''}>Light</option></select></div>

    <div class="modal-actions">
      <button data-x="c">Cancel</button>
      <button data-x="s" class="primary">Save</button>
    </div>
  </div>`;

  ov.querySelector('#setVerify').addEventListener('click', async () => {
    const out = ov.querySelector('#setVerifyOut');
    out.textContent = 'verifying…';
    saveSettings({ serverBase: ov.querySelector('#setServer').value.trim() });
    const eng = await api.checkEngine();
    out.textContent = (eng.server && eng.ffmpeg) ? '✓ ffmpeg server active' : '✗ no ffmpeg server';
    out.style.color = (eng.server && eng.ffmpeg) ? 'var(--ok, #8be0a8)' : '#e6a14b';
  });

  ov.addEventListener('click', (e) => {
    const x = e.target.dataset.x; if (!x) return;
    if (x === 's') {
      // sequence → project
      p.fps = parseInt(ov.querySelector('#setFps').value) || 30;
      const [w, h] = ov.querySelector('#setRes').value.split('x').map(n => parseInt(n));
      p.width = w; p.height = h; p.sampleRate = parseInt(ov.querySelector('#setSr').value) || 48000;
      const pv = document.getElementById('preview');
      pv.width = w; pv.height = h;
      // app settings
      saveSettings({
        defaultEngine: ov.querySelector('#setEngine').value,
        serverBase: ov.querySelector('#setServer').value.trim(),
        proxyWidth: parseInt(ov.querySelector('#setProxy').value) || 640,
      });
      // theme
      const th = ov.querySelector('#setTheme').value;
      document.documentElement.setAttribute('data-theme', th);
      themeToggle.textContent = th === 'dark' ? '🌙' : '☀️';
      localStorage.setItem('rc-theme', th);
      // apply to the export dialog default
      document.getElementById('expEngine').value = getSettings().defaultEngine;
      renderTimeline(); store.emit('seek');
      toast('Settings saved', 'ok');
    }
    document.body.removeChild(ov);
  });
  document.body.appendChild(ov);
}

function resOptions(p) {
  const list = [[1920,1080,'Full HD'],[1280,720,'HD'],[854,480,'SD'],[1080,1080,'Square'],[1080,1920,'Vertical 9:16']];
  if (!list.some(r => r[0]===p.width && r[1]===p.height)) list.unshift([p.width, p.height, 'Current']);
  return list.map(([w,h,n]) => `<option value="${w}x${h}" ${p.width===w&&p.height===h?'selected':''}>${w}×${h} (${n})</option>`).join('');
}
function escapeAttr(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

/* ---------- transport ---------- */
document.querySelector('.transport').addEventListener('click', (e) => {
  const tp = e.target.closest('button')?.dataset.tp; if (!tp) return;
  switch (tp) {
    case 'start': gotoStart(); break;
    case 'end': gotoEnd(); break;
    case 'play': toggle(); break;
    case 'back': stepFrame(-1); break;
    case 'fwd': stepFrame(1); break;
    case 'split': store.splitAtPlayhead() ? toast('Clip split') : toast('No clip under the playhead'); break;
    case 'del': store.selected() ? (store.removeSelected(), toast('Clip deleted')) : toast('No clip selected'); break;
  }
});

/* ---------- keyboard ---------- */
window.addEventListener('keydown', (e) => {
  if (e.target.isContentEditable || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  switch (e.key) {
    case ' ': e.preventDefault(); toggle(); break;
    case 's': case 'S': store.splitAtPlayhead(); break;
    case 'Delete': case 'Backspace': if (store.selected()) store.removeSelected(); break;
    case 'ArrowLeft': stepFrame(-1); break;
    case 'ArrowRight': stepFrame(1); break;
    case 'Home': gotoStart(); break;
    case 'End': gotoEnd(); break;
    case 'v': case 'V': setTool('select'); break;
    case 'b': case 'B': setTool('ripple'); break;
    case 'n': case 'N': setTool('roll'); break;
    case 'y': case 'Y': setTool('slip'); break;
    case 'u': case 'U': setTool('slide'); break;
    case 'm': case 'M': store.addMarkerAt(store.playhead); toast('Marker added', 'ok'); break;
  }
});

/* ---------- zoom ---------- */
const zoom = document.getElementById('zoom');
zoom.addEventListener('input', () => { store.pxPerSec = parseInt(zoom.value); renderTimeline(); });

/* ---------- timeline tools (#6) ---------- */
const tlTools = document.getElementById('tlTools');
const TOOL_NAMES = { select: 'Select', ripple: 'Ripple', roll: 'Roll', slip: 'Slip', slide: 'Slide' };
function setTool(tool) {
  store.tool = tool;
  tlTools.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
  document.querySelector('.timeline').dataset.tool = tool;
  toast('Tool: ' + (TOOL_NAMES[tool] || tool));
}
tlTools.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tool) return setTool(b.dataset.tool);
  if (b.id === 'addMarker') { store.addMarkerAt(store.playhead); toast('Marker added', 'ok'); }
  if (b.id === 'snapToggle') { store.snap = !store.snap; b.classList.toggle('active', store.snap); toast('Magnet ' + (store.snap ? 'on' : 'off')); }
});

/* ---------- export modal ---------- */
const exportModal = document.getElementById('exportModal');
const expProgress = document.getElementById('expProgress');
function openExportModal() {
  if (store.duration() <= 0) return toast('Timeline is empty: add some clips', 'err');
  document.getElementById('expEngine').value = getSettings().defaultEngine;
  exportModal.hidden = false;
  expProgress.hidden = true;
  expProgress.querySelector('.bar').style.width = '0%';
}
exportModal.addEventListener('click', async (e) => {
  const act = e.target.dataset.modal; if (!act) return;
  if (act === 'cancel') { exportModal.hidden = true; return; }
  if (act === 'go') {
    if (store.duration() <= 0) { toast('Timeline is empty: add some clips', 'err'); return; }
    audio.resume(); // unlock the AudioContext within the user gesture
    const goBtn = e.target;
    goBtn.disabled = true;
    const opts = {
      res: document.getElementById('expRes').value,
      fmt: document.getElementById('expFmt').value,
      engine: document.getElementById('expEngine').value,
    };
    expProgress.hidden = false;
    const ui = {
      progress(pct, label) {
        expProgress.querySelector('.bar').style.width = pct + '%';
        expProgress.querySelector('.lbl').textContent = (label || '') + ' ' + Math.round(pct) + '%';
      },
      log(m) { console.log('[export]', m); },
    };
    try {
      const res = await runExport(opts, ui);
      exportModal.hidden = true;
      deliver(res);
      toast('Export complete', 'ok');
    } catch (err) {
      ui.progress(0, 'Error');
      toast('Export failed: ' + err.message, 'err');
    } finally {
      goBtn.disabled = false;
    }
  }
});
function deliver(res) {
  const a = document.createElement('a');
  a.href = res.url;
  a.download = res.filename || (safeProj() + (res.url.endsWith('.webm') ? '.webm' : '.mp4'));
  if (res.kind === 'server') a.target = '_blank';
  document.body.appendChild(a); a.click(); a.remove();
}
function safeProj() { return (store.project.name || 'export').replace(/[^\w\-]+/g, '_'); }

/* ---------- engine badge ---------- */
(async function badge() {
  const el = document.getElementById('engineBadge');
  const eng = await api.checkEngine();
  if (eng.server && eng.ffmpeg) { el.textContent = 'server ffmpeg'; el.className = 'badge ok'; }
  else { el.textContent = 'browser render'; el.className = 'badge warn'; }
  el.title = 'Export engine: ' + el.textContent + ' · Preview: ' + precisionLabel();
})();

/* ---------- startup ---------- */
projName.textContent = store.project.name;
renderTimeline();
renderInspector();
renderBin();
renderLibraries();
initLibraryTabs();
startLoop();

/* restore the project from the local autosave (after a refresh) */
(async function restoreLocal() {
  const saved = loadProjectLocal();
  if (!saved || !saved.tracks || !(saved.media && saved.media.length)) {
    toast('Ready — import a media file to get started');
    return;
  }
  store.load(saved);
  projName.textContent = saved.name || 'Untitled project';
  let recovered = 0, missing = 0;
  for (const m of saved.media) {
    if (m.kind === 'title') { rehydrateTitle(m); recovered++; continue; }
    if (m.kind === 'sequence') { rehydrateSequence(m); recovered++; continue; }
    const blob = await getBlob(m.id);
    if (blob) { await rehydrateFromBlob(m, blob); recovered++; }
    else missing++;
  }
  store.emit('load');
  if (missing) toast(`Project restored — ${missing} media could not be recovered`, 'warn');
  else toast(`Project restored (${recovered} media)`, 'ok');
})();
