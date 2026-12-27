# RotiCut Studio — User Manual

A multitrack video editor that runs in the browser.

---

## 1. Getting started

> ⚠️ **Do not open `index.html` by double-click.** Browsers block JavaScript
> modules under `file://`. The app must be served over http.

**Locally:**
```bash
./start.sh          # starts the server and opens the browser (port 8099)
# or
php -S 127.0.0.1:8099    # then open http://127.0.0.1:8099/
```

**On a host:** upload the folder and open the site URL. Requires PHP 8.1+.
High-quality video rendering (ffmpeg) needs a host with `shell_exec` and
`ffmpeg` (e.g. a VPS). On hosts that don't allow it, export automatically runs
**in the browser** (see §10).

---

## 2. The interface

| Area | Function |
|------|----------|
| **Top bar** | Menu (New, Import, Title, Save/Open, Export) and light/dark theme 🌙/☀️ |
| **Media** (left) | The imported files. Drag them onto the timeline |
| **Preview** (center) | Preview of the edit + playback controls |
| **Inspector** (right) | Effects, keyframes, transitions and text of the selected clip |
| **Timeline** (bottom) | The video (V) and audio (A) tracks with their clips |

---

## 3. Importing media

- **Import media** from the menu, or **drag** files (video/audio/images)
  straight into the *Media* panel.
- Each media item shows a preview, its type and its duration.
- Supported formats depend on the browser (MP4/WebM/MOV, MP3/WAV/OGG, PNG/JPG…).
- **Removing a media item:** hover over the item in the *Media* panel and press
  the **✕** (titles too). If it is used on the timeline you are asked to confirm,
  and the clips that use it are deleted.

---

## 4. Editing on the timeline

- **Adding a clip:** drag a media item from the *Media* panel onto a track.
  Videos/images go on the **V** tracks, audio on the **A** tracks.
- **Moving:** drag the clip; you can also move it to another track of the same
  type. Clips **snap** to the edges of other clips and to the cursor.
- **Trimming:** drag the left/right edges of the clip.
- **Splitting:** move the cursor (playhead) to the spot and press **✂ Split** (or `S`).
- **Deleting:** select the clip and press **🗑** (or `Del`).
- **Zoom:** the *Zoom* slider in the timeline bar.

**Track headers:** each track has **M** (mute) and **S** (solo) buttons;
**audio** tracks also have **D** (ducking, see §13).

---

## 5. Playback (transport) and shortcuts

| Control | Action | Key |
|---------|--------|-----|
| ▶ / ⏸ | Play / Pause | `Space` |
| ⏮ / ⏭ | Start / End | `Home` / `End` |
| ◀ / ▶ | Frame back / forward | `←` / `→` |
| ✂ | Split at the playhead | `S` |
| 🗑 | Delete selected clip | `Del` |

Click the **ruler** to move the cursor in time.

---

## 6. Effects

Select a clip: in the **Inspector** panel you find three groups.

- **Motion:** Position X/Y, Scale, Rotation, Opacity, Flip horizontal/vertical.
- **Color:** Brightness, Contrast, Saturation, Exposure, Hue,
  Temperature, Tint.
- **Style:** Blur, Sharpen, Vignette, Black & white, Sepia.

Move the sliders: the preview updates in real time.

**RGB curves (color grading):** below the effects, the **RGB curves** group shows
a curve editor. Choose the channel (**RGB** master, **R**, **G**, **B**) and
shape the curve: **drag** the points, **click** to add one, **double-click**
to remove it (the end points stay fixed horizontally). Raise the midtones to
brighten, make an "S" shape for more contrast, work on single channels to tint
the color. *Reset channel* / *Reset all* clear the curves.
Curves are visible in the preview and in the browser export.

**Color balance (Lift/Gamma/Gain):** below the curves, adjust **Shadows**,
**Midtones** and **Highlights** separately. For each one: the **color swatch**
tints that tonal range (e.g. shadows toward blue for a cool look), the
**slider** raises/lowers its brightness. *Reset balance* returns everything to
neutral.

**Secondary HSL:** corrects **only one color band**. Press **On**, choose the
**Key color** (the hue to isolate), adjust **Hue range**, **Softness** and
**Min saturation** to define the selection well, then in the **Correction**
section use *Shift hue*, *Saturation* and *Brightness*. Examples: desaturate
everything except skin, or change the color of a single object. Preview and
browser export.

**Mask:** crops the clip with an **Ellipse** or **Rectangle** shape.
Adjust **Center X/Y**, **Width/Height** and **Feather** (soft edge);
**Invert mask** hides the inside instead of the outside. The tracks below stay
visible through the cropped part (useful for spotlights, frames, "holes" in a
layer). Preview and browser export; the server render applies the mask to clips
on the **upper tracks** (overlays).

---

## 7. Keyframes (animating effects)

Next to every parameter there is a **◆**.

1. Move the cursor to the starting point of the animation.
2. Set the value with the slider and press **◆**: this creates a keyframe.
3. Move the cursor forward and change the value: a second keyframe is created.

Between two keyframes the value is **interpolated** automatically (e.g. an
opacity fade, a movement, a zoom). The diamond turns blue when the parameter is
animated.

Under an animated parameter **↳ easing** appears: choose the curve
(Linear, Ease In, Ease Out, Ease In/Out, Hold stepped) for smoother or more
mechanical motion.

> Keyframes are rendered 100% in the **browser** export. The server export uses
> the base value (see §10).

---

## 8. Transitions

Transitions are created by **overlapping two clips** on the same track
(drag the second so that it partly covers the first). The transition indicator
appears in the overlap area.

Select the incoming clip and choose the **type** under *Incoming transition*:
- Cross dissolve, Dip to black, Dip to white,
  Wipe (→/←), Slide (→/←), Push.

---

## 9. Titles and text

1. **Title** menu: creates a title clip in the *Media* panel.
2. Drag it onto a video track (a high one, so it sits above the video).
3. Select it: in the *Inspector* panel you find the full editor.

**Title styles:** at the top, a grid of **presets** (Plain white, Black outline,
Cinema yellow, Lower third, Impact red, Elegant serif): one click applies
color, font, outline, shadow and background at once.

**Text:** content, **font** (10 families), size, color, horizontal/vertical
alignment, **Bold / Italic / Shadow**.

**Outline and background:** outline color and **thickness**, background color
and **opacity**, **Band (lower third)** for a strip behind the text, and
**Background on/off**.

**Animations:** type (Fade in, Fade in/out, Slide up, Slide from right,
Zoom in, **Typewriter**) and **duration**. Animations are visible in the preview
and in the **browser export**.

Titles have a transparent background (except band/background): they overlay the video.

---

## 10. Exporting the video

**Export video** menu → choose resolution, format (MP4/WebM) and **engine**:

- **Automatic:** uses the server (ffmpeg) if available, otherwise the browser.
- **Server (ffmpeg):** maximum quality and speed. Requires a compatible host.
- **Browser (MediaRecorder):** works everywhere, **in real time** (the export
  takes as long as the video). It faithfully captures *all* the effects,
  transitions and keyframes of the preview.

Press **Start render**: when it finishes the file is downloaded.

---

## 11. Saving and reopening the project

- **Save / Open:** saves the project on the server (SQLite database) and reopens it.
- **Export project:** downloads a file of the edit. Formats:
  - `.rcproj` — complete native format;
  - **FCPXML** — exchange with Final Cut;
  - **EDL (CMX 3600)** — classic edit decision list.
- **Import project:** reloads an `.rcproj` or an **FCPXML**.

> Note: `.rcproj`/FCPXML files save the *edit* (clips, cuts, effects),
> not the media. After importing you may need to re-import the source files.

---

## 12. Light / dark theme

The 🌙/☀️ button in the top bar. The choice is remembered.

---

## 13. Advanced audio (volume, pan, ducking, VU)

Select an **audio clip**: in the *Inspector* panel you find the **Audio** group.

- **Volume with keyframes:** press **◆** next to *Volume* to animate the volume
  over time (e.g. a manual fade). As with effects, the **easing** curve
  (Linear/Ease In/Out…) appears.
- **Pan (L↔R):** moves the sound left or right in the stereo field.
- **Fade in / Fade out:** automatic fades at the start/end.

**Automatic ducking:** enable **D** on the header of an audio track (e.g. the
music). During playback, that track is **lowered automatically** when the
**other** audio tracks (e.g. the voice) have sound, and comes back up when they
finish.

**VU meter:** in the transport bar, below the monitor, the **stereo VU meter**
(L/R) shows the output level in real time during playback.

---

## 14. Automatic persistence

The project is **saved automatically in the browser**: when you close or
**reload the page** you find the edit as it was, **media included**.

- The project *structure* (clips, cuts, effects, keyframes, titles) is saved in
  `localStorage`; the *media files* are kept in **IndexedDB** and relinked on
  restart.
- Pressing **New** clears the local cache.
- Saving is local to that browser/computer: to take the project elsewhere use
  **Save** (server) or **Export project** (file).

---

## 15. Pro timeline tools

In the timeline bar, next to "Timeline", are the **editing tools**
(as in professional editors). Select a tool and then act on the clips:

| Tool | Icon | Key | What it does |
|------|:----:|:---:|--------------|
| **Select** | ▭ | `V` | Moves and selects clips (default) |
| **Ripple** | ⇥ | `B` | Drag an edge: the clip shortens/lengthens and **all following clips shift** to close the gap |
| **Roll** | ⇋ | `N` | Drag the **cut point** between two adjacent clips: one lengthens, the other shortens (total duration unchanged) |
| **Slip** | ↔ | `Y` | Drag on the body: **shifts the content** (in/out) without changing position or duration |
| **Slide** | ⇄ | `U` | Drag on the body: **moves the clip** and the neighbours adapt (total duration unchanged) |

- **Markers ⚑** (`M`): adds a marker at the cursor. On the ruler, **click**
  to jump to it, **double-click** to delete it. Clips also snap to markers.
- **Magnet 🧲:** turns **snap** on/off (snapping to clip edges, the cursor and
  markers).

> With Ripple/Roll active the edge handles turn yellow; with Slip/Slide the
> cursor over the clip body becomes a double arrow.

---

## 16. Settings

**Settings** menu (top bar). It gathers the sequence/project settings and the
render settings.

- **Sequence:** frame rate, project resolution, audio sample rate.
- **Render / Engine:** here you choose:
  - **Default engine** for export: Automatic / ffmpeg server / Browser.
  - **ffmpeg server (URL):** if the ffmpeg backend is on another host, enter
    the base address here (e.g. `https://example.com`). Empty = same origin.
    The **Verify server** button checks whether it responds.
- **Proxy:** width of the generated proxies (see §17).
- **Appearance:** light/dark theme.

> The heavy computation (ffmpeg) can live on the server: this setting
> specifies its address or forces rendering in the browser.

---

## 17. Proxies and frame accuracy (WebCodecs)

- **Proxy:** hover over a **video** media item in the *Media* panel and press
  **PX**: a **low-resolution proxy** is created (the bar shows the progress).
  With the proxy active **editing is smoother**; **export always uses the
  original** at full quality. Press **PX** again to turn it on/off.
- **Frame-accurate seek:** where the browser supports it (Chrome/Edge), the
  preview uses **WebCodecs/`requestVideoFrameCallback`** to show the exact frame
  at the timecode when you move or step by one frame (`←`/`→`). The status is
  shown in the tooltip of the badge at the top right.

---

## 18. Clip speed (slow & fast motion)

Select a clip: at the top of the panel you find **Speed / Duration**.

- Use the **slider** (10%–400%) or the quick **presets** (25/50/100/200/400%).
- Below 100% the clip slows down (and gets longer on the timeline); above it
  speeds up (and gets shorter). The **resulting duration** is shown in real time,
  and a **badge with the percentage** appears on the clip in the timeline.
- Audio follows the speed (pitch changes too, there is no "keep pitch").
  All trim tools (including ripple/roll/slip/slide) take the speed into account.
- Rendered in the preview, browser export **and** server export (`setpts`/`atempo`).

---

## 19. Nested sequences (nesting)

Press **Nest** in the top menu: the **entire timeline** is collapsed into a
**nested sequence**, which appears in the *Media* panel (**⧉ SEQ** icon) and is
placed as a **single clip** on V1. From there you can treat it as a normal clip:
move it, cut it, apply effects, color grading, **masks**, speed and
transitions — all of it applies to the nested content as a single block.

Useful for: applying an effect to a group of clips in one go, reorganizing a
complex edit, or building multi-layer compositions.

> Rendered faithfully in the preview and **browser export** (audio included,
> flattened). The **server** render skips sequence clips: to export them use the
> browser.

---

## 20. Known limitations

- A core-feature editor: it does not reproduce all the functions of a professional editor.
- **Server** export: the `xfade` transition is applied on the main track;
  upper tracks are overlaid; effects use the base value (keyframes are not
  interpolated server-side). **Advanced color grading** (curves, Lift/Gamma/Gain,
  Secondary HSL) and **nested sequences** are rendered only in the **browser**
  export. For maximum fidelity use the browser.
- Proprietary native project formats of other editors and AAF are not supported;
  interchange happens via EDL/FCPXML.
