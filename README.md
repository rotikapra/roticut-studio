# RotiCut Studio 🎬

A **multitrack video editor that runs in the browser**.
HTML5 + JavaScript frontend (ES modules, no build step), PHP + SQLite backend,
final render with **ffmpeg** (server) and a **browser fallback** (offline).

## 🎥 Demo
[![RotiCut Studio demo: importing media, editing on the timeline, effects, transitions and titles](docs/demo/preview.gif)](docs/demo/roticut-demo-short.mp4)

▶️ **[Watch the short demo (45 s)](docs/demo/roticut-demo-short.mp4)** · [Full-length demo (2.5 min, download)](docs/demo/roticut-demo.mp4)

## ✨ Features
- **Multitrack timeline**: drag & drop, trim, split, move, snap, zoom.
- **Pro tools**: **Ripple, Roll, Slip, Slide**, **markers** and a **magnet**
  (snap) that can be toggled on and off.
- **Real-time preview** with WebGL compositing and **frame-accurate seek**
  (WebCodecs / `requestVideoFrameCallback`).
- **Effects** (shaders): Motion (position/scale/rotation/flip/opacity),
  Color (brightness/contrast/saturation/exposure/hue/temperature/tint),
  Style (blur/sharpen/vignette/black & white/sepia).
- **Color grading**: **RGB curves**, **Lift/Gamma/Gain color wheels** (shadows/
  midtones/highlights) and **Secondary HSL** (correction on a single color band).
- **Masks**: ellipse/rectangle with feather and inversion (per-clip cropping).
- **Clip speed**: slow & fast motion 10–400% with presets (video + audio).
- **Nested sequences**: collapse the timeline into a sequence clip that can be
  edited as a single block (effects/grading/masks/speed).
- **Effects and Transitions library** with previews, applied in one click.
- **Keyframes** on every parameter, with **easing curves**.
- **Real transitions**: cross dissolve, dip to black, dip to white, wipe,
  slide, push (server via `xfade`).
- **Advanced titles**: preset styles, 10 fonts, outline, *lower-third* band,
  and **animations** (fades, slides, zoom, *typewriter*).
- **Advanced audio**: Web Audio mixer, **volume keyframes** with easing,
  stereo **pan**, automatic **ducking**, **VU meter**, fades, waveform.
- Low-resolution **proxies** for smooth editing (export is always full quality).
- **Video export** to MP4/WebM (ffmpeg server or browser MediaRecorder).
- **Projects**: save/open (SQLite), import/export `.rcproj`, **FCPXML**, **EDL**.
- **Automatic persistence**: the project (media included) survives a refresh
  (localStorage + IndexedDB).
- **Settings**: sequence (fps/resolution/sample rate), render engine +
  **ffmpeg server URL**, proxies, **light/dark theme**.

## 🚀 Getting started
> Do not open `index.html` by double-click (ES modules are blocked on `file://`).
```bash
./start.sh            # starts php -S and opens the browser
# or
php -S 127.0.0.1:8099 # then open http://127.0.0.1:8099/
```
Requires **PHP 8.1+**. Server-side rendering requires `ffmpeg` and `shell_exec`.

## 📖 Documentation
- **[MANUAL.md](MANUAL.md)** — complete user guide.
- **[CLAUDE.md](CLAUDE.md)** — technical architecture.

## 🧱 Stack
HTML5 · CSS · JavaScript (ES modules) · WebGL · Web Audio · PHP 8.1 · SQLite · ffmpeg

## 📄 License
MIT — see [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
