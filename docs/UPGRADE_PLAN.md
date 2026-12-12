# Upgrade plan - ToonForge short-form engine

Source brief: "PROJECT UPGRADE BRIEF: TOONFORGE -> RICK CLIPS SHORT-FORM ENGINE".
Every item is listed. Status values: **done**, **partial**, **next**, **needs external**.

## Chunk 0 - Foundation (done before this brief)

- Scene-plan pipeline: script -> director -> choreography -> renderer -> FFmpeg stitch. **done**
- Word/segment caption timing (`src/captions.mjs`, `src/align.mjs`). **done**
- Synthesized SFX catalog (`src/sfx.mjs`, `assets/sfx/`). **done**
- Optional OpenBone adapter (`src/openbone-adapter.mjs`). **done (bridge, not validated with a real rig)**
- Parallel frame rendering, master audio, per-chunk renderer. **done**
- Quality preflight and storyboard contact sheets. **done**

## Chunk 1 - Script directives and timestamps

- Parse `SFX:` inside `SCENE`/`B-ROLL` blocks. **done** (`scene.sfx`)
- Parse `Music:` inside blocks. **done** (`scene.music`)
- Parse `Camera:` inside blocks. **done** (`scene.cameraEffect` -> punch-in, shake, freeze, dutch, orbit)
- Parse `Text:` (on-screen hook text). **done** (`scene.overlayText` -> opening caption)
- Map parsed cues into the plan schema. **done**
- `--timestamps audio_timestamps.json` CLI flag on `script-to-plan-cli`. **done** (overrides scene durations by index).

## Chunk 2 - Action state machine

- `sprinting`/chase -> run with travel. **done**
- `walk`/approach -> walk with travel. **done**
- `aims`/`reaches waistband`/`draws gun`/`fires` -> point + held gun. **done**
- `spins around` -> turn look direction. **partial**
- `hopping fence` -> hop beat. **next**
- `returns fire` -> point + muzzle effect. **partial**
- `drops to ground`/fall -> down pose. **done**
- Prop visibility per beat (handgun, muzzle flash). **done** (props + effects + hand attachment)
- Location continuity: never default an outdoor beat to a room. **done** (backdrop-name hints + keyword rules)

## Chunk 3 - Camera punch

- Hook punch-in for the first 0-4 s. **done**
- Freeze-frame (hold camera + flash). **done** (`Camera: freeze`)
- Impact shake on gunshots/booms. **partial** - scene-level shake from inferred effects; not yet keyed to SFX timestamps.
- Easing curves (power/spring). **next** - current easing is smoothstep; GSAP/Theatre integration is in Chunk 6.
- Dutch angle on tense beats. **done** (`Camera: dutch` or script keyword)

## Chunk 4 - High-retention captions

- 2-4 word dynamic chunks. **done** (importer chunks at 4 words)
- Active-word highlight color. **done** (active word scales and turns yellow)
- Power-word emphasis (`FIRED`, `MISTAKE`, `HEARTBEAT`). **done** (power words render red, active word yellow).
- 9:16 safe zone placement. **done** (caption y at 84% with wrapping)

## Chunk 5 - Audio

- New SFX presets: heartbeat, siren, footsteps, gunshot_muffled, radio_chatter, synth_drone. **done**
- Voiceover 0 dB / SFX -6 dB / music -18 dB. **done** (voice 1.0, SFX 0.5, music 0.12 with ducking).
- Sidechain ducking of music under narration. **done** (sidechaincompress)
- Automatic ambience/synth bed under scenes. **partial** - `synth_drone` exists, is not auto-mixed.

## Chunk 6 - External libraries and repos

These need npm/binary/model downloads. Nothing below is integrated yet.

- Mixamo / Quaternius rigged GLBs with named clips (Sprint, ReachWaistband, AimPistol, Recoil, FallDown). **done** (CC0 Quaternius rigs fetched via assets/manifest.json; clips mapped to idle/walk/run/shoot/hit)
- `crossFadeTo` clip blending in the GLB mixer. **done** (deterministic 0.25 s weight blend)
- Kalidokit / MediaPipe pose-to-keyframes. **needs external**
- Rive (`@rive-app/canvas`) or Spine runtime for 2D rigs + visemes. **needs external**
- GSAP or Theatre.js camera timelines. **done** for GSAP easing (vendored `power2.inOut`); Theatre.js **next**.
- `postprocessing` / `pmndrs/postprocessing`: chromatic aberration, damage vignette, bloom, motion blur. **done** for bloom + chromatic aberration + damage vignette (v6.35.3, vendored, driven by scene effects); motion blur **next** (comic speed lines stand in for now).
- Kenney / Quaternius modular city and interior kits. **done** for Quaternius building/house GLBs (fetched via manifest, usable as prop.gltf)
- Three-Mesh-UI or Canvas2D comic billboards ("BANG!", "!"). **done** for Canvas2D comic billboards; Three-Mesh-UI **next**
- WhisperX / whisper.cpp / insanely-fast-whisper word alignment (`scripts/align-audio.mjs`). **needs external**
- Rhubarb Lip Sync Preston Blair mouth cues. **needs external**
- Tone.js / FFmpeg sidechaincompress / amerge audio layering. **partial** (FFmpeg path exists)
- Puppeteer/Playwright + fluent-ffmpeg + p-limit hardening with deterministic seek. **partial** - we already use CDP + `window.renderFrame(t)` deterministically; the extra packages are optional.

## Chunk 7 - Verification

- `npm test` green. **done** at each commit.
- `npm run quality -- examples/rickclips-short.json --min-score 75`. **done** (90/100)
- Storyboard for the short. **done** (`out/rickclips-storyboard.jpg`)
- End-to-end render of the short with voiceover. **done** (41.08 s, 9:16)

## Execution rules

1. One chunk per commit, tests green before pushing.
2. External-library chunks start with an npm install and a minimal integration, then a render check.
3. Every visual change ends with a storyboard/render so the result is inspectable.
4. Never claim an item is done unless it was rendered or tested.
