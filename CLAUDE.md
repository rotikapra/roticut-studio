# RotiCut Studio — web video editor

A multitrack video editor that runs in the browser (HTML5 + JS ES modules) with a PHP + SQLite backend and a final render via **ffmpeg** (server) with a **MediaRecorder fallback** (browser, offline).

## Getting started
**Important: it must be served over http, not opened by double-click.** ES modules (`<script type="module">`) are blocked by browsers under `file://` (CORS error "origin null"). Use:
```bash
./start.sh           # starts php -S and opens the browser (port 8099 by default)
# or
php -S 127.0.0.1:8099   # then open http://127.0.0.1:8099/
```
On a host: upload the folder; PHP 8.1+ is required. Server-side rendering needs `ffmpeg` in the PATH and `shell_exec` enabled (e.g. a VPS). Without them, the client automatically renders in the browser.

## Frontend architecture (`assets/js/`, ES modules)
- **state.js** — project/EDL model (`fps`, `width/height`, `media[]`, `tracks[]` with `clips[]`) + observable store (`store.on/emit`), selection, `splitAtPlayhead()`, `duration()`. A clip has `start,in,out,gain,fadeIn,fadeOut,transition,fx{brightness,contrast,saturation,opacity,scale}`.
- **media.js** — file import (video/audio/images), `objectURL`, metadata reading, thumbnails, audio decoding for waveforms; media bin rendering; `runtime` (Map id→{element,thumb,audioBuffer}). **Nesting**: `createNestFromTimeline` collapses the whole timeline into `project.nests[]` ({id,name,tracks}) and creates a `kind:'sequence'` media (with `nestId`, duration) placed as the only clip on V1; `rehydrateSequence` for refresh; `sequenceThumb` bin placeholder.
- **Nested sequences (nesting)**: a `kind:'sequence'` clip references a `nest` (mini-EDL). In the preview, `renderNestFrame(seqMedia, nestT, depth)` composes the nest's tracks in an offscreen compositor from the `nestComps[slot]` pool (incremental slot `nestRenderIdx` reset every frame, no collisions even with side-by-side sequences/transitions) and returns its canvas, used as the source by the outer clip (with its fx/grading/mask). `drawClip`/`drawTransition` accept `(cmp, depth)`; `composite(T)` extracted for testability. Audio is flattened by `collectAudioClips()` (recursive: cumulative offset/speed). Server render: sequence clips are **skipped** (nesting only via browser export).
- **audio.js** — Web Audio graph: per-track gain, master, buffer-source scheduling with fades, mute; `drawWaveform()`. **Advanced audio**: per-clip stereo pan (`StereoPanner`), **keyframed volume** envelope (`setValueCurveAtTime`, sampled easing), automatic per-track **ducking** (`applyDucking`, curve on trackGain), stereo **VU meter** (`getLevels()` via L/R `AnalyserNode`, drawn in `preview.js`).
- **persist.js** — automatic local persistence: project structure in `localStorage` (`rc-autosave-v1`), **media blobs in IndexedDB** (`roticut/media`); restore on refresh in `main.js` with `rehydrateFromBlob`/`rehydrateTitle` (media.js). Cleared by "New".
- **effects.js** — WebGL `GLCompositor`: transform (position/scale/rotation/flip), color (brightness/contrast/saturation/exposure/hue/temperature/tint), style (blur/sharpen/vignette/grayscale/sepia), opacity. **RGB curves** (color grading): 256x1 LUT on texture unit 1 in the shader (`uLUT`/`uUseLUT`), built by `buildCurveLUT(curves)` with `makeCurveSampler` (monotone Hermite, Fritsch–Carlson); `isIdentityCurves` skips the LUT. `FX_PARAMS`/`FX_GROUPS`, `TRANSITIONS`. `comp.fill()` for dips.
- **curveeditor.js** — interactive curve editor (canvas) for `clip.curves` ({rgb,r,g,b} = points {x,y}); drag/add/remove points, channel tabs, reset. Updates `clip.curves`; the preview redraws from rAF (per-clip cached LUT in `preview.js`); autosave via `store.emit('touch')`.
- **Secondary HSL**: `clip.secondary` ({on,color,range,soft,satMin,dHue,dSat,dLum}, `defaultSecondary()`). `computeSecondary` derives the key hue from the color; the shader (`uSec*` uniforms, `rgb2hsv`/`hsv2rgb`) builds a mask on the hue band (circular distance + saturation threshold) and applies hue shift/saturation/brightness only there (`mix(orig, corr, mq)`). `secFor` cache in preview, "Secondary HSL" group in the inspector. Browser-only in export (like curves/LGG).
- **Masks**: `clip.mask` ({type:'ellipse'|'rect', cx,cy,w,h,feather,invert} in 0..1 UV space, `null`=none; `defaultMask()`). Shader: `uMaskType/uMaskCenter/uMaskSize/uMaskFeather/uMaskInvert` uniforms → `c.a *= cov` (ellipse: `1-smoothstep` on normalized distance; rectangle: product of per-axis smoothsteps; soft feather). UI in the inspector ("Mask" group: shape + center/size/feather/invert, video-only, emits `'touch'`). Honored in the preview, transitions (A/B) and browser export; the server export applies the mask to the alpha of **overlay tracks** via `geq` (ellipse/rectangle + feather + invert).
- **Color balance (Lift/Gamma/Gain)**: `clip.color` ({shadows,mids,highlights} = {color,lum}); `computeLGG`/`isNeutralColor` in effects.js → vec3 uniforms `uLift/uGamma/uGain` (+`uUseLGG`), shader `pow(c*gain+lift, 1/gamma)`; per-clip cache in preview; UI in the inspector ("Color balance" group, emit('touch')). Curves and LGG are also rendered in transitions; the browser export captures them.
- **preview.js** — playback engine: clock anchored to `performance.now()` (independent of the AudioContext, so it never stalls), video-track compositing bottom to top, **real transitions** between overlapping clips (`drawTransition`: dissolve/dip-black/dip-white/wipe/slide/push), **keyframe** evaluation (`resolvedParams`), transport, playhead. `startLoop()` starts the rAF.
- **timeline.js** — ruler/tracks/clips rendering, zoom, drag & drop from the bin, clip moving (also between tracks of the same type), trim with handles, snap, waveform/thumbs on clips. **Pro tools (#6)**: `store.tool` (select/ripple/roll/slip/slide) + `store.snap` (magnet); `rippleTrim`/`rollTrim`/`slipDrag`/`slideDrag` (validated duration invariants); **markers** on `project.markers` rendered on the ruler (click=go to, double-click=delete). **✕** button on the bin → `removeMediaFully` (clip+runtime+objectURL+blob).
- **inspector.js** — "Inspector" panel of the selected clip (fx sliders, audio gain/fade, transition). **Speed/Duration**: group with a 10–400% slider + presets (25/50/100/200/400%), live resulting duration (`speedDurGroup`/`applySpeed`, emit `'speed'`).
- **Clip speed (slow/fast motion)**: `clip.speed` (1 = normal). Central helpers in state.js: `clipDur(clip)=(out-in)/speed` (timeline duration), `srcAt(clip,localT)=in+localT*speed` (maps timeline time→source), `clipSpeed`. Playback: `el.playbackRate=speed` + seek with `srcAt` (preview.js); audio via `src.playbackRate` and scheduling in output time with `stop()` (audio.js). Timeline: width/snap/indicators and all tools (trim, ripple/roll/slip/slide) convert the px delta to source with `*speed` (per clip); `%` badge on the clip. Server render: `setpts=(PTS-STARTPTS)/speed` (video) and an `atempo` chain (audio) in export.php; durations via `cdur`. EDL/FCPXML interchange uses `clipDur` on the timeline side.
- **export.js** — `runExport`: ffmpeg server if available, otherwise `MediaRecorder` on `canvas.captureStream()` + audio (real time, WebM/MP4 output depending on browser support).
- **project-io.js** — save/open on the server, native `.rcproj` file import/export (JSON), best-effort media upload.
- **interchange.js** — **EDL (CMX 3600)** and **FCPXML** export, **FCPXML** import (standard exchange formats).
- **webcodecs.js** (#7) — `seekExact` (frame-accurate seek via `requestVideoFrameCallback`, with WebCodecs `VideoFrame` when available), `grabFrame`, `makeProxy` (low-resolution proxy via canvas+MediaRecorder). `precisionLabel()` for the badge. In `preview.js`: `elementFor` uses the proxy while editing, `setExportMode(true)` forces the originals on export.
- **settings.js** (#7/Settings) — app preferences in `localStorage` (`rc-settings-v1`): `defaultEngine`, `serverBase` (remote ffmpeg endpoint, used by `api-client.js`), `proxyWidth`. *Sequence* settings (fps/resolution/sampleRate) stay in the project. "Settings" dialog in `main.js` (`openSettings`).
- **api-client.js** — fetch to the backend; the base endpoint is `serverBase()` (Settings) + `api/`.
- **main.js** — wiring: menu, transport, keyboard (Space play, S split, Del delete, ←/→ frame, Home/End), light/dark theme (persisted), engine badge, export dialog.

## Backend (`api/`, PHP 8.1 + SQLite)
- **_lib.php** — utilities, `db()` (SQLite in `data/editor.sqlite`, `projects` table), `safe_upload_name`, `resolve_upload` (anti traversal), `ffmpeg_bin`, `can_exec`.
- **upload.php** — media upload to `uploads/` (extension whitelist, max 512MB).
- **project_save / project_list / project_load.php** — project CRUD on SQLite (serialized JSON).
- **export.php** — `?probe=1` reports whether the server can render; on POST it builds the **ffmpeg filter_complex** from the EDL (video-track overlay with `enable=between`, `eq` for color, `colorchannelmixer` for opacity, `amix` for audio with `adelay`/`volume`) and writes to `renders/`.

## Data
- `data/` — SQLite + protected by `.htaccess` (`Require all denied`).
- `uploads/` — uploaded media (served statically, referenced as `uploads/...`).
- `renders/` — video output.

## Theme
🌙/☀️ toggle in the topbar; `data-theme="dark|light"` on `<html>`, CSS variable overrides, choice saved in `localStorage` (`rc-theme`).

## Effects, transitions, keyframes, titles (iteration 2)
- **Effects** (WebGL shaders): Motion (posX/posY/scale/rotation/flipH/flipV/opacity), Color (brightness/contrast/saturation/exposure/hue/temperature/tint), Style (blur/sharpen/vignette/B&W/sepia).
- **Real transitions** created by overlapping two clips on the same track: cross dissolve, dip to black, dip to white, wipe, slide, push. Type chosen in the inspector. The preview truly blends; the server uses **`xfade`** on the main track.
- **Keyframes**: ◆ button next to every fx parameter adds a keyframe at the playhead; linear interpolation. Full fidelity in the **browser** export (captures the real preview).
- **Titles/text**: the "Title" button creates a title clip (canvas), editable in the inspector; server via `drawtext`. **Advanced titles (#8)**: `TITLE_FONTS`, `TITLE_STYLES` (style presets), `TITLE_ANIMS`; extended model (font/italic/stroke{color,width}/bg+bgOpacity/band/anim{type,dur}); `renderTitleCanvas` draws the outline and the lower-third band and supports `typeProgress` (typewriter); `titleAnimOpts(ti,localT,clipLen)` → opts (alpha/slide/scale/typeProgress) applied in `preview.drawClip`. Browser-only animations (the server export stays static via drawtext).

## Known limitations — technical honesty
- A full professional editor is not the goal: it is a working editor with the core functions.
- **Export fidelity**: the **browser** render (MediaRecorder) captures the real preview → it honors *all* effects, transitions on every track and keyframes. The **server (ffmpeg)** render: `xfade` only on the main track (the upper tracks are overlays). **Keyframes are interpolated server-side** for brightness/contrast/saturation/exposure/hue/B&W/rotation (time-varying expressions `eq eval=frame`/`hue`/`rotate`); keyframed opacity/scale/position stay browser-only. Centered XY transform offset.
- **Advanced color grading** (RGB curves, Lift/Gamma/Gain, Secondary HSL): faithful in the preview and **browser export**; **not** applied in the ffmpeg server render (which only handles eq/hue/temp/blur etc.). Use the browser export for full grading.
- **Clip speed**: audio pitch changes too (no "keep pitch"). Reverse is not supported (HTML `<video>` elements do not play backwards reliably). The server render uses a chained `atempo`; the browser export captures the real preview.
- **Masks**: ellipse/rectangle shapes with feather and inversion (no freehand polygon/bezier mask and no tracking). Faithful in the preview and browser export; the server applies them only to overlay tracks (alpha) via `geq`, not to the main background track.
- **Nesting**: "Nest" collapses the whole timeline into a sequence (there is no multi-selection of single clips); double-clicking to enter/edit the nest is not planned yet (edit by re-nesting). Rendered faithfully in the preview and **browser export**; the ffmpeg server render skips sequence clips. Nested audio is flattened (cumulative offset/speed).
- Only one video element per media in the preview (multiple clips from the same media in parallel: future).
- Proprietary native project formats of other editors and AAF are not supported by choice; interchange via EDL/FCPXML.
- WebCodecs as a seek-precision upgrade (`<video>` elements are used for now).
