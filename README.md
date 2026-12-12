# ToonForge

A reusable, programmatic animated-video pipeline. ToonForge accepts a structured scene plan (JSON), optional narration, music, and sound effects, then renders an MP4. The renderer is independent of paid AI video-generation services.

> **Prototype 0.1+:** animated 2D cartoon characters staged inside perspective-projected 3D environments; procedural props; walking and mouth movement; moving cameras; scene transitions; timed captions; narration/music/SFX mixing; H.264 MP4 output. 
>
> **Renderers:** `--renderer three` is now the default: real Three.js environments (procedural geometry, lights/shadows/fog/camera) with animated 2D cartoon characters/captions. Use `--renderer 2d` for the lighter 2.5D Canvas fallback. The scene-plan contract is shared by both renderers. Target visual direction is RicksClips-style (2D cartoon characters in 3D environments), but styles are intended to be swappable presets.

Create a storyboard contact sheet with one representative frame from the middle of each scene:

```bash
node scripts/storyboard.mjs examples/demo.json --out out/demo-storyboard.jpg
```

Use `--renderer 2d` for the lightweight fallback or `--columns 4` for a wider contact sheet. This renders preview frames only; it does not render or encode the full video.

## Visual quality preflight

Run a static quality pass before spending time rendering:

```bash
node scripts/quality-check.mjs examples/demo.json
node scripts/quality-check.mjs examples/demo.json --json
node scripts/quality-check.mjs examples/demo.json --min-score 75
```

The checker scores a plan and flags likely issues such as repeated shot sizes, static long shots, sparse sets, crowded close-ups, overlapping character placements, long/dense captions, and overlapping subtitle intervals. Findings are advisory and do not rewrite your plan; use them as a shot-list review before rendering. A score threshold exits with status 2 when the plan falls below the requested minimum.

## Requirements

- Node.js 24 or newer
- FFmpeg (`ffmpeg` and `ffprobe`) on `PATH`
- Chromium or Chrome on `PATH` (`chromium`, `google-chrome`, or `chrome`), or set `CHROMIUM_PATH`

No npm packages, Python packages, GPU, paid API, or external asset downloads are required for the current prototype. The GitHub Actions workflow uses Node 24.

## Quick start

```bash
npm test
npm run check
npm run render -- examples/demo.json --renderer three --out out/demo.mp4
```

The demo renders a 6-second vertical clip at 540×960 and 24 fps using the Three.js environment renderer by default. Use `--renderer 2d` for the fallback. To render a landscape video:

```bash
npm run render -- examples/demo.json --format 16:9 --out out/demo-landscape.mp4
```

To try the early Three.js 3D-environment backend (same scene plan):

```bash
npm run render -- examples/demo.json --renderer three --out out/demo-three.mp4
```

Add your recorded voiceover:

```bash
npm run render -- examples/demo.json --audio narration.wav --out out/with-voice.mp4
```

Optional background music can be supplied with `--music bed.mp3`. Scene-local sound effects can be listed in the scene plan under `sounds`; their file paths are relative to the JSON plan.

## Scene plan

The scene plan is the rendering contract. Each scene defines a duration, environment preset, camera path, characters, props, caption intervals, and optional sound cues. See [`docs/SCENE_PLAN.md`](docs/SCENE_PLAN.md), [`examples/demo.json`](examples/demo.json), and [`examples/router-portal.json`](examples/router-portal.json).

- Coordinates use a right-handed 3D-style world with **Y up**.
- `camera.from` and `camera.to` are the initial camera position and target; `endFrom` / `endTo` provide a smooth camera move.
- Characters have stable IDs, visual properties, actions/poses (`idle/walk/run`, `wave/point/think/celebrate`), look direction, and optional `speech` intervals. The mouth animation follows these intervals.
- `style` (or `stylePreset`) selects a visual preset (e.g. `default`, `rickclips`, `scifi_comedy`, `noir`) so looks can be swapped without changing the scene contract.
- `lighting` selects a mood preset (`day`, `night`, `dusk`, `dawn`, `golden`, `neon`, `noir`, `horror`, `cozy`, `storm`, `sci_fi`) or takes a custom object; it drives shading, tint, vignette, and Three.js lights/fog.
- Camera supports angles and moves via `roll`, `orbit`, `shake`, and `endFrom`/`endTo`: low/high/overhead/shoulder/POV angles, push-in, pull-out, pan, tilt, whip-pan, orbit, and handheld.
- `B-ROLL (0:04 - 0:07): description` lines create visual-only cutaways with no characters or dialogue.
- Sound effects are synthesized by the repo (`assets/sfx/*.wav`) and inferred from script keywords, so no downloads or third-party licences are needed.
- Captions and speech intervals are timed in seconds relative to their scene. Timestamp imports now display one word at a time. Provide `words: [{ "word": "hello", "start": 1.2, "end": 1.55 }]` at the top level (absolute audio seconds) or inside a segment (segment-local seconds) for exact timing. Without word-level timestamps, word intervals are estimated across the segment; this is not phoneme-accurate ASR alignment. Script conversion now generates scene-local choreography cues for walk/run movement, poses, expressions and talking, with explicit tracks taking priority.

## Script to scene plan (step 3)

Generate a starter plan from a simple script:

```bash
node src/script-to-plan-cli.mjs examples/router-portal.script.txt --out out/router-portal.generated.json
node src/render.mjs out/router-portal.generated.json --renderer 2d --out out/router-portal.mp4
```

The converter (`src/script-to-plan.mjs` + `src/director.mjs`) is deterministic and AI-free: it infers characters, looks, sets, props, blocking, shot choice, camera moves, expressions, poses, captions, and mouth timing from the script. An external AI can also write the scene-plan JSON directly; validate it with:

```bash
node scripts/validate-plan.mjs examples/router-portal.json
```

If your narration arrives as a timestamped segments file (`{ segments: [{ scene, start: "0:04", end: "0:14", voiceover, sfx, music }] }`), import it together with the script:

```bash
node scripts/import-timestamps.mjs my-script.txt audio_timestamps.json --audio voice.mp3 --out examples/my-plan.json
```

It keeps the segment spine, scales it to the real audio duration, merges the visual prompts from overlapping script scenes, turns `voiceover` text into captions, and maps listed SFX names to the synthesized catalog. See `examples/police-chase.json`.

In GitHub Actions you can skip the local conversion: set the `script` input of either workflow to a committed script path (optionally with `timings` and `audio`) and the cloud job converts it to a plan before rendering. The `plan` input is ignored when `script` is set.

## Voice alignment

Re-time captions and mouth movement from the real voiceover instead of word-count estimates:

```bash
# Word timings from your TTS/ASR step (JSON, SRT, VTT, or "start end word" lines)
node src/script-to-plan-cli.mjs examples/router-portal.script.txt \
  --timings examples/router-portal.words.json --out out/router-portal.aligned.json

# Or let FFmpeg detect speech regions in the voiceover
node src/script-to-plan-cli.mjs script.txt --audio narration.wav --out out/plan.json
```

- `--timings` accepts `[{ "word", "start", "end" }]` JSON, Whisper-style `{ "segments": [...] }` or `{ "words": [...] }`, SRT/VTT cues, or plain `start end word` lines.
- `--audio` runs FFmpeg silence detection (`--threshold`, default `-35dB`; `--min-silence`, default `0.25`) and fits lines into detected speech regions.
- Aligned dialogue timing flows into captions and speech intervals, and a scene is extended when its speech overruns the scripted duration.

## External assets

Backdrops and sprites can be supplied per scene. Paths are resolved from the repository root:

```json
{
  "environment": { "background": "assets/backdrops/garage-lab.svg" },
  "characters": [{ "id": "rick", "sprite": "assets/sprites/character-scientist.svg" }],
  "props": [{ "type": "portal", "sprite": "assets/sprites/portal-swirl.svg", "worldHeight": 2.9 }]
}
```

SVG, PNG, JPEG, WebP, GIF, and AVIF images load through the static server in both renderers. Sprite characters replace the vector character; sprite props render as depth-sorted billboards; `environment.background` replaces the procedural set while props still layer in 3D. See `examples/garage-lab-assets.script.txt`.

Remote assets (images, voiceover, music) can be listed in `assets/manifest.json` (copy `assets/manifest.example.json`):

```json
{ "files": [{ "url": "https://example.com/city.png", "path": "assets/backdrops/city.png" }] }
```

`node scripts/fetch-assets.mjs` downloads them into the repository (existing files are skipped; `--force` re-downloads), and both GitHub workflows run it before rendering. Anything the plan references by path can be fetched this way.

## Chunked rendering (step 4)

For longer videos, render in scene-boundary chunks and concatenate:

```bash
node src/render-chunked.mjs examples/router-portal.json --chunk-seconds 20 --renderer 2d --format 9:16 --out out/router-portal-chunked.mp4
```

## Parallel rendering (step 5)

Split a video into frame ranges, render them in parallel, then stitch and mux the master audio once:

```bash
node scripts/render-parallel.mjs examples/router-portal.json --workers 4 --out out/final.mp4
```

The same split is available to CI: `.github/workflows/render-longform.yml` computes the frame matrix, runs one job per chunk, prepares master audio in its own job, downloads all frame artifacts, and stitches them in a final job. Scenes may set their own `renderer`, and chunk boundaries always follow renderer groups, so a single video can mix 2D and Three.js scenes (`examples/mixed-renderer.json`). Benchmark `--workers 1/2/4/8` before raising the default; parallel jobs are only faster when runner concurrency and artifact overhead allow it.

Local benchmark (11 s / 264-frame example, 2D, 540×960): 1 worker 35.9 s, 2 workers 33.0 s, 4 workers 37.9 s. Chrome startup and encoding overhead dominate short clips; longer videos benefit more from additional workers.

## Durations, ratios, and quality

- `--format 9:16` (default) for vertical shorts, `--format 16:9` for landscape long-form.
- No hard duration cap. Short clips up to ~120 s fit in one job; for 5-minute-plus videos use the parallel pipeline so every job stays well inside its timeout.
- `--workers` accepts any count from 1 to 8 (the workflow exposes 1-8 as a choice).
- `--capture jpeg` (the workflow default) writes JPEG intermediates: much faster to encode and far smaller artifacts than PNG. `--capture png` keeps lossless frames for maximum quality.
- `--quality 85` tunes JPEG quality, `--crf 20` tunes the final H.264 encode (lower is better quality).

## AI director and asset generation

The AI stages are optional adapters - the deterministic director always works offline.

```bash
# LLM-directed plan (falls back to the deterministic director without a key)
node scripts/ai-direct.mjs my-script.txt --out examples/ai-plan.json
node scripts/ai-direct.mjs my-script.txt --out out/plan.json --mock

# Asset manifest + generated (or fixture) backgrounds and props
node scripts/ai-assets.mjs examples/stickman-test.json --out assets/generated --mock
```

Environment variables (or GitHub Actions Secrets - never commit them):

- `TOONFORGE_LLM_API_KEY`, optional `TOONFORGE_LLM_BASE_URL`, `TOONFORGE_LLM_MODEL`
- `TOONFORGE_IMAGE_API_KEY`, optional `TOONFORGE_IMAGE_BASE_URL`, `TOONFORGE_IMAGE_MODEL`

Both CLIs target OpenAI-compatible endpoints by default, validate every generated plan before writing it, and retry with the validation error when a plan is malformed. `--mock` uses fixtures and never calls a paid API.

## Architecture

- `src/scene-plan.mjs` validates scene plans and creates a global scene timeline.
- `src/renderer.mjs` creates the procedural environment and 2D character animation, with perspective camera projection.
- `src/render.mjs` drives headless Chromium through the Chrome DevTools Protocol, captures frames, and encodes/mixes the final MP4 through FFmpeg. It does not require Playwright.
- `assets/` holds reusable backdrops and sprites. External images can be referenced from any scene through `environment.background`, `character.sprite`, or `prop.sprite`.
- `.github/workflows/render.yml` renders a whole video in one job. `.github/workflows/render-longform.yml` splits frames across parallel jobs and stitches them, following the reference long-form architecture.

The scene-plan contract is deliberately independent of the renderer. A full Three.js or Blender backend can be introduced later without changing how scripts, captions, character definitions, and shot plans are represented.

## Current limitations

- Script conversion is a deterministic starter parser (`SCENE` / `Visual Prompt` / `Dialogue` text or structured JSON). It produces timed captions, character speaking intervals, camera presets, and basic props; it is not an LLM script director yet.
- `--renderer three` is a hybrid backend (real 3D environment + procedural 2D cartoon overlay), not a full skeletal 3D animation engine. Character height defaults to 1.35 world units and may be overridden per character with `worldHeight`. Complex 3D character interaction and full skeletal rigs are later milestones. The current choreography schema is ToonForge's own lightweight cue format; it is not the OpenBone runtime and does not load `.obone` rigs yet.
- Visual styles are preset-based now (`default`, `rickclips`, `scifi_comedy`, `noir`); custom per-project preset files and deeper art-direction controls are later milestones.
- Voiceover is muxed into the final video. Caption and mouth timings are supplied explicitly or estimated by the script parser; automatic transcription/word alignment is not implemented yet.
- Chunked rendering splits at scene boundaries, so cross-scene fades may be simplified at chunk edges.
- Parallel rendering is implemented (`scripts/render-parallel.mjs` and the long-form workflow), but default worker counts still need benchmarking on real hardware; `--workers 4` is a conservative default.

## GitHub Actions and quotas

The workflow uses a standard `ubuntu-latest` runner with a 30-minute job timeout. GitHub currently lists private-repository standard Linux runners as 2 CPU / 8 GB RAM / 14 GB SSD, while public-repository standard Linux runners are 4 CPU / 16 GB RAM / 14 GB SSD. Private-repository usage draws on the account's included compute and can be billed after the allowance is exhausted. The current GitHub Free limits table lists $12 of included compute usage and 500 MB of artifact storage. ToonForge retains artifacts for seven days to avoid keeping large MP4s indefinitely. Re-check your account billing and GitHub's live documentation before frequent or long renders.

References:

- [GitHub Actions billing and usage](https://docs.github.com/en/actions/concepts/billing-and-usage)
- [GitHub-hosted runner specifications](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)
- [GitHub Actions limits](https://docs.github.com/en/actions/reference/limits)

## Licences and research

ToonForge's original code is MIT. The prototype uses procedural drawings and geometry; no third-party models, fonts, textures, music, or sound effects are bundled. Track every imported asset and exact licence in [`ASSET_CREDITS.md`](ASSET_CREDITS.md).

The research notes in [`docs/RESEARCH.md`](docs/RESEARCH.md) record the inspected public repositories and their licence boundaries. In particular, the RicksClips-related repository currently reports CC BY 4.0, the `claude-3d-animated-shorts` repository reports MIT, and `studio-anime` has no repository licence displayed. ToonForge does not copy their source code or assets in this prototype.

## Skeletal characters with OpenBone

To use a real OpenBone rig, install dependencies and build the browser runtime once:

```bash
npm install
npm run build:openbone
```

Add an `openbone` object to a character in your scene plan. The source path is relative to the ToonForge project root:

```json
{
  "id": "mira",
  "name": "Mira",
  "position": [0, 0, 0],
  "openbone": {
    "src": "assets/characters/mira.obone",
    "stateMachine": "Mira",
    "worldHeight": 1.35,
    "inputs": {
      "walk": "walk",
      "run": "run",
      "talking": "talking",
      "pose": "pose",
      "expression": "expression"
    }
  }
}
```

Export the rig as a runtime-ready `.obone` document from the OpenBone editor. The configured input names must exist in that rig's selected state machine. If the rig has no state machine, use `animation` and/or an `animations` map (for example `{"idle":"Idle","walk":"Walk","run":"Run"}`) instead. Set `openbone.scale` to override automatic artboard scaling, and `openbone.offset` to fine-tune its world placement. Characters without an `openbone.src` continue to use ToonForge's procedural 2D renderer.

The Three.js renderer loads rigs once per scene character, disables rig audio/scripts for predictable video rendering, and advances each rig from scene time zero in fixed 1/60-second steps. This supports deterministic frame-range and parallel renders. OpenBone's renderer needs a stencil buffer, which ToonForge enables when any rig is present. The 2D fallback renderer does not load OpenBone rigs.
