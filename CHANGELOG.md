# Changelog

## 0.2.0

ToonForge v2: directed animation and captions on top of the render pipeline.

- Scene choreography: deterministic per-scene cue tracks (movement, pose, expression, talking) generated from visuals and dialogue, shared by both renderers, validated, and overridable per character.
- Word-by-word captions from exact timestamps or estimated word spans (`src/captions.mjs`).
- Visual quality preflight (`src/quality.mjs`, `npm run quality`) and storyboard contact sheets (`scripts/storyboard.mjs`).
- Optional OpenBone skeletal-animation bridge for the Three.js renderer (`src/openbone-adapter.mjs`, `npm run build:openbone`); documented as an initial bridge, not a finished rig workflow.
- RicksClips-style framing: smaller character and caption defaults.
- Three.js is the default renderer in both GitHub workflows; the 2D renderer remains the fallback.
- New "Choreography validation" CI workflow: unit tests, OpenBone bundle build, plan validation, Three.js frame capture, quality preflight, and storyboard smoke test.
- Voice alignment: re-time dialogue, captions, and mouth intervals from external word timings (JSON/SRT/VTT/plain lines) or FFmpeg-detected speech regions; `--timings` and `--audio` flags on the script CLI.
- Master-audio stage: `scripts/prepare-audio.mjs` mixes narration, music, and SFX once; the long-form workflow uploads it and the stitch job muxes it.
- Per-scene renderer overrides: chunk boundaries follow renderer groups, so one video can mix `2d` and `three` scenes.
- Deeper character rig: walk/run cycles, expression system, body types, hair styles, accessories, bigger cartoon eyes.
- Lighting presets (`src/lighting.mjs`) shared by both renderers, plus night/storm atmosphere.
- Camera language: low/high/overhead/shoulder/POV angles, dutch roll, push-in/pull-out, pan, tilt, whip-pan, orbit, handheld shake (`src/camera.mjs`).
- B-roll cutaway scenes (`B-ROLL` script lines).
- Self-generated sound effects (`src/sfx.mjs`, `assets/sfx/`) inferred from script keywords.
- Frame-capture options (`--capture jpeg|png`, `--quality`, `--crf`), workers 1-8, and duration/ratio guidance for 9:16 shorts up to 120 s and 16:9 long-form of 5 min or more.
- Manifest-based external asset fetching (`assets/manifest.json`).

## 0.1.0

First public prototype.

- Scene-plan JSON contract with validation and a deterministic global timeline.
- 2D Canvas renderer (2.5D perspective environments) and an optional Three.js WebGL backend for real 3D environments with a 2D character/caption overlay.
- Procedural environments (`room`, `street`, `forest`, `outdoor`, `studio`) and props (`crate`, `bench`, `streetlamp`, `tree`, `sign`, `table`, `portal`, `router`, `flask`, `tv`, `desk`).
- Cartoon characters with poses, expressions, blink, look direction, accessories, and speech-driven mouth motion.
- External image assets: `environment.background`, `character.sprite`, and `prop.sprite` (depth-sorted billboards).
- Style presets: `default`, `rickclips`, `scifi_comedy`, `noir`.
- Deterministic, AI-free script director plus a screenplay-text parser (`SCENE`, `Visual Prompt`, `Dialogue`, `Characters`, `Background`, `Sprite`).
- Narration, background music, and scene-local sound effects mixed into the final MP4 through FFmpeg.
- Chunked rendering, frame-range rendering, parallel local orchestration, and a GitHub Actions matrix workflow (`render-longform.yml`) that stitches frame artifacts and muxes the master audio once.
- Headless Chromium rendering over the Chrome DevTools Protocol (no Playwright); 19 Node test-suite checks.
