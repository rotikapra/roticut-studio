/* =====================================================================
   media.js — file import, metadata decoding, thumbnails, media bin
   ===================================================================== */
import { store, uid, newProject, makeClip } from './state.js';
import { audio } from './audio.js';
import { putBlob, deleteBlob } from './persist.js';
import { makeProxy } from './webcodecs.js';
import { getSettings } from './settings.js';

const binList = document.getElementById('binList');
const binCount = document.getElementById('binCount');

/* runtime registry: media id -> { element, objectURL, thumb, audioBuffer } */
export const runtime = new Map();

function kindOf(file) {
  if (file.type.startsWith('video')) return 'video';
  if (file.type.startsWith('audio')) return 'audio';
  if (file.type.startsWith('image')) return 'image';
  // fallback by extension
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (['mp4', 'webm', 'mov', 'mkv', 'ogv'].includes(ext)) return 'video';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext)) return 'audio';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)) return 'image';
  return 'video';
}

export async function importFiles(fileList) {
  const files = Array.from(fileList);
  for (const file of files) {
    try { await importOne(file); }
    catch (e) { console.error('import failed', file.name, e); }
  }
  renderBin();
}

function importOne(file) {
  return new Promise((resolve, reject) => {
    const kind = kindOf(file);
    const url = URL.createObjectURL(file);
    const media = {
      id: uid('m'), name: file.name, kind, src: url,
      duration: 0, width: 0, height: 0, hasAudio: kind !== 'image', _file: file,
    };

    const finish = (rt) => {
      runtime.set(media.id, rt);
      store.addMedia(media);
      putBlob(media.id, file).catch(() => {});   // persistence across refresh
      resolve(media);
    };

    if (kind === 'image') {
      const img = new Image();
      img.onload = () => {
        media.width = img.naturalWidth; media.height = img.naturalHeight;
        media.duration = 5; // default image duration
        finish({ element: img, objectURL: url, thumb: url });
      };
      img.onerror = reject;
      img.src = url;
      return;
    }

    const el = document.createElement(kind === 'audio' ? 'audio' : 'video');
    el.preload = 'auto'; el.muted = true; el.src = url; el.crossOrigin = 'anonymous';
    el.addEventListener('loadedmetadata', async () => {
      media.duration = isFinite(el.duration) ? el.duration : 0;
      media.width = el.videoWidth || 0; media.height = el.videoHeight || 0;
      let thumb = null;
      if (kind === 'video') { try { thumb = await grabThumb(el); } catch (_) {} }
      // decode audio for waveform/mix (best-effort)
      decodeAudio(media).catch(() => {});
      finish({ element: el, objectURL: url, thumb });
    }, { once: true });
    el.addEventListener('error', () => reject(new Error('decode failed: ' + file.name)), { once: true });
  });
}

function grabThumb(video) {
  return new Promise((resolve, reject) => {
    const seekTo = Math.min(1, (video.duration || 2) / 3);
    const onSeek = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 104; c.height = 64;
        c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.6));
      } catch (e) { reject(e); }
      video.removeEventListener('seeked', onSeek);
      video.currentTime = 0;
    };
    video.addEventListener('seeked', onSeek);
    video.currentTime = seekTo;
  });
}

async function decodeAudio(media) {
  if (!media.hasAudio || !media._file) return;
  const buf = await media._file.arrayBuffer();
  const ctx = audio.ctx;
  const audioBuffer = await ctx.decodeAudioData(buf.slice(0));
  const rt = runtime.get(media.id) || {};
  rt.audioBuffer = audioBuffer;
  runtime.set(media.id, rt);
  store.emit('audio-decoded');
}

/* ---------- rehydration after a refresh ----------
   Rebuilds the runtime element of a media item already in the project,
   starting from the File retrieved from IndexedDB. */
export function rehydrateFromBlob(media, file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    media.src = url; media._file = file;
    media.useProxy = false;   // the proxy is runtime-only: it must be regenerated after a refresh
    if (media.kind === 'image') {
      const img = new Image();
      img.onload = () => { runtime.set(media.id, { element: img, objectURL: url, thumb: url }); resolve(); };
      img.onerror = () => resolve();
      img.src = url;
      return;
    }
    const el = document.createElement(media.kind === 'audio' ? 'audio' : 'video');
    el.preload = 'auto'; el.muted = true; el.src = url; el.crossOrigin = 'anonymous';
    el.addEventListener('loadedmetadata', async () => {
      let thumb = null;
      if (media.kind === 'video') { try { thumb = await grabThumb(el); } catch (_) {} }
      decodeAudio(media).catch(() => {});
      runtime.set(media.id, { element: el, objectURL: url, thumb });
      resolve();
    }, { once: true });
    el.addEventListener('error', () => resolve(), { once: true });
  });
}

/* rebuilds the runtime canvas of a title after a refresh */
export function rehydrateTitle(media) {
  const canvas = document.createElement('canvas');
  renderTitleCanvas(canvas, media.title || defaultTitle(), media.width || 1280, media.height || 720);
  runtime.set(media.id, { element: canvas, thumb: canvas.toDataURL('image/jpeg', 0.5) });
}

/* ---------- titles / text ---------- */
export const TITLE_FONTS = [
  'Segoe UI', 'Arial', 'Georgia', 'Times New Roman', 'Courier New',
  'Verdana', 'Trebuchet MS', 'Impact', 'Comic Sans MS', 'Palatino Linotype',
];

/* style presets */
export const TITLE_STYLES = [
  { name: 'Plain white', s: { color: '#ffffff', bold: true, shadow: true, stroke: { color: '#000000', width: 0 }, bg: 'transparent', band: false, font: 'Segoe UI' } },
  { name: 'Black outline',  s: { color: '#ffffff', bold: true, shadow: false, stroke: { color: '#000000', width: 6 }, bg: 'transparent', band: false, font: 'Arial' } },
  { name: 'Cinema yellow',  s: { color: '#ffe14d', bold: true, shadow: true, stroke: { color: '#3a2a00', width: 3 }, bg: 'transparent', band: false, font: 'Georgia' } },
  { name: 'Lower third',     s: { color: '#ffffff', bold: true, shadow: false, stroke: { color: '#000000', width: 0 }, bg: '#000000', band: true, bgOpacity: 0.55, align: 'left', valign: 'bottom', font: 'Segoe UI' } },
  { name: 'Impact red',     s: { color: '#ffffff', bold: true, shadow: true, stroke: { color: '#8a0000', width: 5 }, bg: 'transparent', band: false, font: 'Impact' } },
  { name: 'Elegant serif',  s: { color: '#f4f1e8', bold: false, shadow: true, stroke: { color: '#000000', width: 0 }, bg: 'transparent', band: false, font: 'Palatino Linotype' } },
];

/* preset animations (rendered in the preview and in the browser export) */
export const TITLE_ANIMS = [
  { key: 'none',       label: 'None' },
  { key: 'fadeIn',     label: 'Fade in' },
  { key: 'fadeInOut',  label: 'Fade in/out' },
  { key: 'slideUp',    label: 'Slide up' },
  { key: 'slideLeft',  label: 'Slide from right' },
  { key: 'zoomIn',     label: 'Zoom in' },
  { key: 'typewriter', label: 'Typewriter' },
];

export function defaultTitle() {
  return {
    text: 'Title', fontSize: 80, color: '#ffffff', bg: 'transparent', bgOpacity: 0.55, band: false,
    align: 'center', valign: 'middle', font: 'Segoe UI', bold: true, italic: false, shadow: true,
    stroke: { color: '#000000', width: 0 },
    anim: { type: 'none', dur: 1 },
  };
}

/* progress 0..1 for the typewriter; null = full text (static) */
export function renderTitleCanvas(canvas, ti, W = 1280, H = 720, typeProgress = null) {
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const fontSize = ti.fontSize || 80;
  const weight = ti.bold ? '700' : '400';
  const style = ti.italic ? 'italic ' : '';
  ctx.font = `${style}${weight} ${fontSize}px "${ti.font || 'Segoe UI'}", sans-serif`;
  ctx.textAlign = ti.align || 'center';
  ctx.textBaseline = 'middle';

  let lines = String(ti.text || '').split('\n');
  if (typeProgress != null) {
    const full = lines.join('\n');
    const n = Math.round(full.length * Math.max(0, Math.min(1, typeProgress)));
    lines = full.slice(0, n).split('\n');
  }
  const lh = fontSize * 1.2;
  const x = ti.align === 'left' ? W * 0.08 : ti.align === 'right' ? W * 0.92 : W / 2;
  let y = ti.valign === 'top' ? H * 0.15 : ti.valign === 'bottom' ? H * 0.85 : H / 2;
  y -= (lines.length - 1) * lh / 2;

  // band / background
  if (ti.band && ti.bg && ti.bg !== 'transparent') {
    const pad = fontSize * 0.45;
    const bandH = lines.length * lh + pad * 2;
    ctx.save();
    ctx.globalAlpha = ti.bgOpacity ?? 0.55;
    ctx.fillStyle = ti.bg;
    ctx.fillRect(0, y - lh / 2 - pad, W, bandH);
    ctx.restore();
  } else if (!ti.band && ti.bg && ti.bg !== 'transparent') {
    ctx.save(); ctx.globalAlpha = ti.bgOpacity ?? 1; ctx.fillStyle = ti.bg; ctx.fillRect(0, 0, W, H); ctx.restore();
  }

  const st = ti.stroke || { width: 0 };
  lines.forEach((ln, i) => {
    const ly = y + i * lh;
    if (ti.shadow) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3; }
    else { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; }
    if (st.width > 0) {
      ctx.linejoin = 'round'; ctx.lineWidth = st.width; ctx.strokeStyle = st.color || '#000';
      ctx.strokeText(ln, x, ly);
    }
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; // no shadow on the fill if already on the outline
    if (ti.shadow && st.width <= 0) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3; }
    ctx.fillStyle = ti.color || '#fff';
    ctx.fillText(ln, x, ly);
  });
}

/* title animation parameters at progress p (0..1 over the clip duration) */
export function titleAnimOpts(ti, localT, clipLen) {
  const a = ti.anim || { type: 'none' };
  if (!a.type || a.type === 'none') return null;
  const dur = Math.min(a.dur || 1, clipLen || 1);
  const tIn = Math.max(0, Math.min(1, localT / dur));
  const tOut = Math.max(0, Math.min(1, (clipLen - localT) / dur));
  switch (a.type) {
    case 'fadeIn':     return { alpha: tIn };
    case 'fadeInOut':  return { alpha: Math.min(tIn, tOut) };
    case 'slideUp':    return { slide: [0, (1 - tIn) * 0.5], alpha: tIn };
    case 'slideLeft':  return { slide: [(1 - tIn) * 0.6, 0], alpha: tIn };
    case 'zoomIn':     return { scale: 0.7 + 0.3 * tIn, alpha: tIn };
    case 'typewriter': return { typeProgress: tIn };
    default:           return null;
  }
}

export function createTitle(project) {
  const ti = defaultTitle();
  const media = { id: uid('m'), name: 'Title', kind: 'title', src: '', duration: 5,
                  width: project.width, height: project.height, hasAudio: false, title: ti };
  const canvas = document.createElement('canvas');
  renderTitleCanvas(canvas, ti, project.width, project.height);
  runtime.set(media.id, { element: canvas, thumb: canvas.toDataURL('image/jpeg', 0.5) });
  store.addMedia(media);
  renderBin();
  return media;
}

/* ---------- nested sequences (nesting) ---------- */
let _nestN = 0;

/* thumbnail/placeholder for a sequence clip */
function sequenceThumb(W = 1280, H = 720) {
  const c = document.createElement('canvas'); c.width = 104; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#2a2440'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#6a5acd'; x.lineWidth = 2; x.strokeRect(3, 3, c.width - 6, c.height - 6);
  x.fillStyle = '#bcaef0'; x.font = 'bold 13px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('⧉ SEQ', c.width / 2, c.height / 2);
  return c.toDataURL('image/jpeg', 0.6);
}

/* collapses the whole current timeline into a nested sequence and places it
   as a single clip on V1 (like a "Nest" applied to the sequence). */
export function createNestFromTimeline(project) {
  const dur = store.duration();
  if (dur <= 0) { window.__toast && window.__toast('Timeline is empty: nothing to nest', 'err'); return null; }
  const nest = {
    id: uid('nest'),
    name: 'Nested sequence ' + (++_nestN),
    tracks: JSON.parse(JSON.stringify(project.tracks)),
  };
  if (!project.nests) project.nests = [];
  project.nests.push(nest);

  const hasAudio = nest.tracks.some(t => t.type === 'audio' && t.clips.length)
    || nest.tracks.some(t => t.clips.some(c => { const m = store.media(c.mediaId); return m && m.hasAudio; }));
  const media = {
    id: uid('m'), name: nest.name, kind: 'sequence', src: '',
    duration: dur, width: project.width, height: project.height, hasAudio, nestId: nest.id,
  };
  runtime.set(media.id, { element: null, thumb: sequenceThumb(project.width, project.height) });
  project.media.push(media);

  // fresh timeline with the sequence as the only clip on V1
  project.tracks = newProject().tracks;
  const v1 = project.tracks.find(t => t.type === 'video' && t.name === 'V1') || project.tracks.find(t => t.type === 'video');
  v1.clips.push(makeClip(media, 0, 'video'));

  store.selectedClip = null;
  store.emit('load');
  window.__toast && window.__toast('Nested sequence created', 'ok');
  return media;
}

/* rebuilds the runtime of a sequence clip after a refresh */
export function rehydrateSequence(media) {
  runtime.set(media.id, { element: null, thumb: sequenceThumb(media.width || 1280, media.height || 720) });
}

export function updateTitle(media) {
  const rt = runtime.get(media.id);
  if (!rt || !rt.element) return;
  renderTitleCanvas(rt.element, media.title, media.width, media.height);
  rt.thumb = rt.element.toDataURL('image/jpeg', 0.5);
  store.emit('clips');
}

/* fully removes a media item: clips, runtime, objectURL, proxy, persisted blob */
export function removeMediaFully(id) {
  const rt = runtime.get(id);
  if (rt && rt.objectURL) { try { URL.revokeObjectURL(rt.objectURL); } catch (_) {} }
  if (rt && rt.proxyURL) { try { URL.revokeObjectURL(rt.proxyURL); } catch (_) {} }
  runtime.delete(id);
  deleteBlob(id).catch(() => {});
  store.removeMedia(id);
}

/* creates (or toggles) a low-resolution proxy for the video clip */
async function toggleProxy(m, btn) {
  const rt = runtime.get(m.id) || {};
  if (rt.proxyEl) {                       // already exists: toggle
    m.useProxy = !m.useProxy;
    btn.classList.toggle('on', m.useProxy);
    store.emit('clips');
    window.__toast && window.__toast('Proxy ' + (m.useProxy ? 'on' : 'off'), 'ok');
    return;
  }
  if (m.kind !== 'video' || !rt.element) return;
  btn.disabled = true; const old = btn.textContent;
  const targetW = getSettings().proxyWidth || 640;
  const blob = await makeProxy(rt.element, { targetW, onProgress: p => { btn.textContent = Math.round(p * 100) + '%'; } });
  btn.disabled = false; btn.textContent = old;
  if (!blob) return window.__toast && window.__toast('Proxy failed', 'err');
  const url = URL.createObjectURL(blob);
  const pv = document.createElement('video');
  pv.src = url; pv.muted = true; pv.preload = 'auto'; pv.crossOrigin = 'anonymous';
  rt.proxyEl = pv; rt.proxyURL = url; runtime.set(m.id, rt);
  m.useProxy = true; btn.classList.add('on');
  store.emit('clips');
  window.__toast && window.__toast('Proxy created (smoother editing)', 'ok');
}

/* ---------- media bin rendering ---------- */
export function renderBin() {
  const media = store.project.media;
  binCount.textContent = media.length;
  if (!media.length) {
    binList.innerHTML = '<div class="empty">Drag files here<br>or press <b>Import media</b></div>';
    return;
  }
  binList.innerHTML = '';
  for (const m of media) {
    const rt = runtime.get(m.id) || {};
    const item = document.createElement('div');
    item.className = 'bin-item';
    item.draggable = true;
    item.dataset.mediaId = m.id;
    const thumbStyle = rt.thumb ? `style="background-image:url('${rt.thumb}')"` : '';
    const dur = m.duration ? secsToClock(m.duration) : '—';
    item.innerHTML = `
      <div class="bin-thumb ${m.kind === 'audio' ? 'audio' : ''}" ${thumbStyle}>
        ${m.kind === 'audio' ? '♪' : (rt.thumb ? '' : m.kind.toUpperCase().slice(0, 3))}
      </div>
      <div class="bin-meta">
        <div class="bin-name" title="${escapeAttr(m.name)}">${escapeHtml(m.name)}</div>
        <div class="bin-sub">${m.kind} · ${dur}${m.useProxy ? ' · <span class="proxy-tag">proxy</span>' : ''}</div>
      </div>
      ${m.kind === 'video' ? `<button class="bin-proxy${m.useProxy ? ' on' : ''}" title="Create/use a low-resolution proxy for smoother editing">PX</button>` : ''}
      <button class="bin-del" title="Remove from project">✕</button>`;
    item.addEventListener('dragstart', (e) => {
      item.classList.add('dragging');
      e.dataTransfer.setData('text/media-id', m.id);
      e.dataTransfer.effectAllowed = 'copy';
    });
    item.addEventListener('dragend', () => item.classList.remove('dragging'));
    item.querySelector('.bin-del').addEventListener('click', (e) => {
      e.stopPropagation();
      const used = store.project.tracks.some(t => t.clips.some(c => c.mediaId === m.id));
      if (used && !confirm(`Remove "${m.name}"? Clips that use it will be deleted too.`)) return;
      removeMediaFully(m.id);
      window.__toast && window.__toast('Media removed', 'ok');
    });
    const pxBtn = item.querySelector('.bin-proxy');
    if (pxBtn) pxBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleProxy(m, pxBtn); });
    binList.appendChild(item);
  }
}

function secsToClock(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function escapeAttr(s) { return escapeHtml(s); }
