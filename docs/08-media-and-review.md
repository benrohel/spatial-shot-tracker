# Media & Review Player

Figma treats video as decoration — a rectangle that loops. In VFX, watching the
frames *is* the work: dailies, versions, wipes, "go back two frames, the matte
pops". A tracker that plays media properly replaces the second tool people keep
open next to the tracker.

So media is a first-class citizen here, in three surfaces backed by one engine:
the canvas thumbnail, the inspector player, and a full **review player with
comparison mode**.

## Media kinds

`MediaKind` grows from `image | video` to `image | video | sequence`, where a
sequence is a numbered image sequence played as a clip. All three drive the same
transport interface, so the player never branches on kind above the source layer.

## What the browser can actually decode

This constraint shapes the whole feature, so it is stated up front:

- **Plays natively:** H.264/AAC in MP4, VP9/Opus and AV1 in WebM, HEVC on Safari.
- **Does not play natively:** ProRes, DNxHR, EXR and DPX sequences, most 10/12-bit
  and alpha-carrying masters — i.e. most of what a VFX vendor actually renders.

Therefore the app plays **proxies**, and proxy generation is a backend concern
behind `MediaAdapter`, never in the UI.

- Local prototype: drop a file on a frame → object URL, no upload. If the browser
  can decode it, it plays; if not, the frame shows an explicit `unsupported —
  needs proxy` state rather than a broken element.
- Later: a resolution ladder per media item, and optional in-browser transcode of
  short clips via WebCodecs/ffmpeg.wasm. Not on the critical path.
- Dropping a video on a **version** attaches media. Dropping it on a **task**
  creates the next version and attaches it — the fast path from render to review.

## Model

`MediaItem` extends with a frame domain and delivery info:

```
MediaItem {
  id, entityId, label, createdAt,
  kind: 'image' | 'video' | 'sequence',
  url, posterUrl?,
  fps, frameCount, startFrame, startTimecode?,
  width, height, durationMs,
  colorspace?: 'srgb' | 'rec709' | 'acescg',
  proxies?: { label, url, height }[],
  state: 'ready' | 'transcoding' | 'unsupported'
}
```

**Frames are the unit of truth.** Comments, in/out points, and comparison sync all
speak frames; seconds exist only at the boundary with the media element. Pure
`frameFromTime` / `timeFromFrame` / `timecodeFromFrame` helpers live in
`src/domain/media.ts` with tests — including 23.976 and 29.97 drop-frame, which is
where naive conversions drift by a frame over a long clip.

## Frame accuracy

- Seek to a frame with `currentTime = (frame + 0.5) / fps`; the half-frame offset
  keeps a seek off the boundary between two frames.
- Read the presented frame back through `requestVideoFrameCallback` (`mediaTime`
  → frame). `currentTime` is not trusted during playback.
- The HUD shows frame number **and** SMPTE timecode with the clip's start offset,
  because notes are given in both.
- Stepping while paused is exact; stepping while playing pauses first.

## One engine, three surfaces

A `PlaybackController` owns the frame domain and the state machine — play, pause,
step, seek, rate, loop, in/out — and is testable without a DOM player. Every
surface is a thin skin over it:

1. **Canvas thumbnail pane** (exists today): poster-first, muted, no transport
   beyond play/pause, scrub-on-hover once the frame is large enough.
2. **Inspector player**: the selected version, full transport, docked right.
3. **Review player**: full-viewport dailies mode.

## Transport keymap

Active only while a player is focused; the canvas tool keymap is suspended so
`F`, `C`, and friends do not fight the transport.

| Key | Action |
| --- | --- |
| `Space` | play / pause |
| `J` `K` `L` | shuttle reverse / stop / forward — repeat to step 2×, 4×, 8× |
| `←` `→` | ±1 frame (`Shift` = ±10) |
| `Home` `End` | first / last frame (of the in-out range if set) |
| `I` `O` | set in / out (`Alt` clears) |
| `P` | loop the in-out range |
| `Z` / `Shift+Z` | 1:1 pixels / fit |
| `Esc` | leave the player |

## Review player

Entered with `R` from any version, task, or shot — or from the toolbar.

- **Playlist** built from the selection: versions of the entity, or every version
  in the selected set, walked with `↑` / `↓`.
- **Viewport** with zoom and pan, 1:1 and fit, letterboxed on the canvas surface
  colour from `docs/06-visual-language.md`.
- **Scrub bar carries comment markers**; clicking one seeks to that frame and
  opens its thread.
- **Notes column** is the entity's comment thread. Posting while the player is
  open stamps the current frame, which is exactly the timecode anchor described
  in `docs/05-comments-and-presence.md`.
- **Status actions inline** — approve / needs work — run as production commands
  and post a system message into the thread.
- Audio plays here and only here; the canvas is always muted.

## Comparison mode

**Pairing**

- Automatic: the current version against the previous version of the same task.
- Manual: select two or more versions on the canvas → Compare (`⌘\`).

**Modes**

- Side by side (2-up, or a 4-up grid)
- Wipe, vertical or horizontal, with a draggable handle (`\` toggles)
- Difference, with a gain control so small deltas are visible
- Blend / onion-skin on an opacity slider
- Hold `X` to flash B against A — the fastest way to see what moved

**Sync**

- Locked by frame (default), by timecode, or by a manual offset when a version
  was rendered with a different handle length. Nudge B by ±n frames.
- Mismatched fps falls back to time-locking, with a visible warning.
- Mismatched resolution letterboxes to the larger; difference mode requires
  matching resolutions and says so rather than silently resampling.

**Rendering**

Both sources decode into **one WebGL canvas**, drawn once per animation frame
from a single presentation clock. Two `<video>` elements playing side by side
drift, and drift is unacceptable when the point is to compare frames. Wipe,
difference, and blend become shader operations on two textures.

Fallback where WebGL is unavailable: two stacked `<video>` elements with a
`clip-path` wipe; difference mode is disabled rather than approximated.

## Performance rules

These extend the budgets in `docs/07-responsiveness.md`.

- A **pool of ~6 video elements**, reused across frames. Never one element per
  canvas frame — that is how a 2,000-frame board dies.
- Canvas frames show a poster until they pass the media reveal threshold; at most
  ~3 clips play at once, and offscreen playback pauses immediately.
- Opening the review player pauses all canvas playback.
- Decode at the proxy resolution nearest the displayed size, from the ladder.
- Scrubbing seeks to keyframes for the preview and resolves the exact frame on
  release.
- Budget: step-frame → paint within one frame interval; comparison mode sustains
  24fps on two 1080p proxies.

## Tests

- Frame/time/timecode round-trips, including 23.976 and 29.97 drop-frame
- Comparison offset math across frame-lock, timecode-lock, and manual offset
- Playlist ordering derived from an entity selection
- `PlaybackController` state machine: play → step → in/out clamping → loop

## Adapter seam

`MediaAdapter { resolve(mediaId): MediaSource, requestProxy(mediaId, height) }`.
The UI never learns whether a file is a local object URL, an S3 key, or an
Aquarium asset — the same rule that governs production data.
