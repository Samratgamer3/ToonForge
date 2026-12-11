# ToonForge

A reusable, programmatic animated-video pipeline. ToonForge accepts a structured scene plan (JSON), optional narration, music, and sound effects, then renders an MP4. The renderer is independent of paid AI video-generation services.

> **Prototype 0.1+:** animated 2D cartoon characters staged inside perspective-projected 3D environments; procedural props; walking and mouth movement; moving cameras; scene transitions; timed captions; narration/music/SFX mixing; H.264 MP4 output. 
>
> **Renderers:** `--renderer 2d` (default) is the original lightweight 2.5D Canvas renderer. `--renderer three` is an early Three.js WebGL backend for real 3D environments (procedural geometry, lights/shadows/fog/camera) with a 2D character/caption overlay; it keeps the same scene-plan contract so styles/backends can evolve without changing scene JSON. Target visual direction is RicksClips-style (2D cartoon characters in 3D environments), but styles are intended to be swappable presets.

## Requirements

- Node.js 22 or newer
- FFmpeg (`ffmpeg` and `ffprobe`) on `PATH`
- Chromium or Chrome on `PATH` (`chromium`, `google-chrome`, or `chrome`), or set `CHROMIUM_PATH`

No npm packages, Python packages, GPU, paid API, or external asset downloads are required for the current prototype.

## Quick start

```bash
npm test
npm run check
npm run render -- examples/demo.json --out out/demo.mp4
```

The demo renders a 6-second vertical clip at 540×960 and 24 fps. To render a landscape video:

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

The scene plan is the rendering contract. Each scene defines a duration, environment preset, camera path, characters, props, caption intervals, and optional sound cues. See [`docs/SCENE_PLAN.md`](docs/SCENE_PLAN.md) and [`examples/demo.json`](examples/demo.json).

- Coordinates use a right-handed 3D-style world with **Y up**.
- `camera.from` and `camera.to` are the initial camera position and target; `endFrom` / `endTo` provide a smooth camera move.
- Characters have stable IDs, visual properties, actions, and optional `speech` intervals. The mouth animation follows these intervals.
- Captions and speech intervals are timed in seconds relative to their scene. For accurate voice synchronisation, provide timings from your script/audio alignment process.

## Architecture

- `src/scene-plan.mjs` validates scene plans and creates a global scene timeline.
- `src/renderer.mjs` creates the procedural environment and 2D character animation, with perspective camera projection.
- `src/render.mjs` drives headless Chromium through the Chrome DevTools Protocol, captures frames, and encodes/mixes the final MP4 through FFmpeg. It does not require Playwright.
- `assets/` is the extension point for reusable character, environment, and prop packages. The first demo uses procedural geometry only.
- `.github/workflows/render.yml` is a manual GitHub Actions workflow. It validates the plan, renders the MP4, and uploads a seven-day artifact.

The scene-plan contract is deliberately independent of the renderer. A full Three.js or Blender backend can be introduced later without changing how scripts, captions, character definitions, and shot plans are represented.

## Current limitations

- Scripts are not yet automatically converted into scene plans. For now, create or edit the JSON scene plan.
- `--renderer three` is an early hybrid backend (real 3D environment + 2D character overlay), not a full skeletal 3D animation engine. Characters are vector-drawn 2D figures; complex interaction, true 3D occlusion, and deforming rigs are later milestones.
- Visual style is not yet a full preset system; RicksClips-style is the target direction and style swapping is planned (keep scene-plan contract stable).
- Voiceover is muxed into the final video. Caption and mouth timings are supplied explicitly in scene JSON; automatic transcription/word alignment is not implemented yet.
- Rendering is sequential in this first prototype. Chunked long-form rendering and stitching will be added after benchmark data is collected.

## GitHub Actions and quotas

The workflow uses a standard `ubuntu-latest` runner with a 30-minute job timeout. GitHub currently lists private-repository standard Linux runners as 2 CPU / 8 GB RAM / 14 GB SSD, while public-repository standard Linux runners are 4 CPU / 16 GB RAM / 14 GB SSD. Private-repository usage draws on the account's included compute and can be billed after the allowance is exhausted. The current GitHub Free limits table lists $12 of included compute usage and 500 MB of artifact storage. ToonForge retains artifacts for seven days to avoid keeping large MP4s indefinitely. Re-check your account billing and GitHub's live documentation before frequent or long renders.

References:

- [GitHub Actions billing and usage](https://docs.github.com/en/actions/concepts/billing-and-usage)
- [GitHub-hosted runner specifications](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)
- [GitHub Actions limits](https://docs.github.com/en/actions/reference/limits)

## Licences and research

ToonForge's original code is MIT. The prototype uses procedural drawings and geometry; no third-party models, fonts, textures, music, or sound effects are bundled. Track every imported asset and exact licence in [`ASSET_CREDITS.md`](ASSET_CREDITS.md).

The research notes in [`docs/RESEARCH.md`](docs/RESEARCH.md) record the inspected public repositories and their licence boundaries. In particular, the RicksClips-related repository currently reports CC BY 4.0, the `claude-3d-animated-shorts` repository reports MIT, and `studio-anime` has no repository licence displayed. ToonForge does not copy their source code or assets in this prototype.
