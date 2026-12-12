# ToonForge — AI continuation handoff

Last updated: 2026-12-12 (second assistant session, Claude)

## Repository state

- Repository: https://github.com/Samratgamer3/ToonForge
- Continue on branch: `improve/rickclips-visuals-audio`
- Draft PR: https://github.com/Samratgamer3/ToonForge/pull/1
- `main` must remain untouched; do not merge PR #1 without the owner's explicit approval.
- Latest known commit before this handoff work: `d97c116860d6cbbdf1cd1ae91019745d6501658f`. Read the live branch head after this handoff commit.
- Owner explicitly asked for this handoff now because the current assistant session is ending. All intended changes should be committed before stopping.

## Verified in the latest session (local clone at commit d97c116)

Done and confirmed by running it, not assumed:

- `npm install` succeeds; `package-lock.json` is generated and pins `@openbone/three` 0.4.20 (exists on npm). **Commit the lockfile** (it was untracked).
- `npm test`: 67/67 pass, including the tolerance fix for the OpenBone transform tests.
- `npm run build:openbone` succeeds. The bundle exports `OpenBoneObject3D`; its prototype has `setInput(name, value)`, `play(animation, loop = true, fade = 0)`, `update(dt)` and `dispose()`, matching how `src/renderer-three.mjs` calls them.
- `npm run validate` passes for demo, mixed-renderer, police-chase and router-portal. `npm run quality -- examples/demo.json` scores 100/100.
- `src/vendor/openbone-three.bundle.js` is generated, untracked and not in `.gitignore`. Decide: gitignore it (CI rebuilds it) or commit it.

**CI status (checked via GitHub, 2026-12-12): FAILING.** Both `test` check runs for head `d97c116` (push + PR) completed with conclusion `failure` (runs 48926096356 and 48926092249). Everything before the Chrome step passes locally on Node 22 (install, 67 tests, OpenBone bundle build, plan validation, quality check), so the failure is most likely in a browser-dependent step (Three.js frame capture or storyboard) or in the Chrome setup step. The exact failing step is unknown: logs were not readable without a GitHub login. **First task for the next AI: open the failed job's logs, identify the red step, and fix it.**

Still NOT verified (no Chromium in that session):

- Three.js capture, storyboard and any real OpenBone rig rendering in Chromium.
- Items 5-8 in the task list below are all still open.

Note: the repo root contains a large ElevenLabs mp3, `audio_timestamps.json` and `rickclips_ai_script (1).txt`; consider moving them under `examples/` or `assets/` and renaming the script file.

## Product goal

Build a local, reproducible cartoon video pipeline inspired by the supplied RicksClips reference: relatively small 2D cartoon characters acting inside detailed 3D environments; cinematic camera variety; visible movement, gestures and prop interaction; captions synced word-by-word to narration. Avoid static characters, giant characters filling the frame, and scenes that do not match the narration. Prefer free/open-source local tooling over paid video-generation APIs.

The owner prefers direct, point-to-point communication.

## Implemented before OpenBone work

### Character scale and captions
- Default procedural character world height reduced from 2.65 to 1.35, with per-character overrides.
- RicksClips and sci-fi caption sizing reduced.
- Fixed speech fallback when a character has an empty speech array.

### Direction and choreography
- Added deterministic scene-local choreography sampling in `src/choreography.mjs`.
- Wired choreography into both the 2D renderer and Three.js renderer.
- Director infers walk/run, movement, pose, expression and talking cues from visual prompts and dialogue.
- Explicit choreography tracks override generated defaults for that character.

### Word-level captions
- `src/captions.mjs` generates one caption interval per word.
- Uses exact word timestamps when supplied; otherwise estimates word spans using text length and punctuation.
- `scripts/import-timestamps.mjs` imports word timings from supported timestamp structures.

### Quality and storyboard
- `src/quality.mjs` and `scripts/quality-check.mjs` provide advisory plan checks; run with `npm run quality -- examples/demo.json`.
- `scripts/storyboard.mjs` renders representative scene frames and builds a contact sheet.
- CI includes tests, example plan validation, Three.js capture, OpenBone bundle build/check, quality check and storyboard smoke test.
- Three.js is the default renderer; the existing 2D renderer remains available as fallback.

## OpenBone integration — honest status

The branch now contains an **initial optional runtime bridge**, not a production-validated full character workflow.

Added:
- Exact dependency declarations for `@openbone/three` and `esbuild` in `package.json`.
- `scripts/build-openbone.mjs` and `src/openbone-entry.mjs` to bundle the browser runtime while externalizing Three.js.
- `src/openbone-adapter.mjs` for optional rig config, artboard transform, input mapping, direct animation mapping and fixed-step advancement.
- Optional rig loading and rendering in `src/renderer-three.mjs`.
- Adapter unit tests in `tests/openbone-adapter.test.mjs`.
- Scene plan config example documented below.

Official docs checked:
- https://openbone.io/packages/three/
- https://openbone.io/packages/runtime/
- https://github.com/UXCentury/open-bone

OpenBone Three docs describe `OpenBoneObject3D.from(src, options)`, `update(dt)`, `setInput(name,value)`, `play(animation,loop)`, and an `artboard` rectangle in y-up skeleton coordinates. A stencil buffer is required for clipping masks. Confirm every call against the exact installed package version.

**Not done / not validated:** no original ToonForge .obone rig is committed; no real rig has yet been confirmed rendering end-to-end in Chromium; no visual review of scale, orientation, camera framing or depth sorting; no comparison of sequential and frame-range outputs with a real rig. Do not tell the owner that OpenBone support is finished.

## Immediate next tasks (priority order)

1. Fetch current branch head, then open the failing GitHub Actions job logs for that exact SHA (see CI status above) and fix the red step. Do not assume the earlier floating-point test fix was the only problem.
2. Run `npm install`, `npm test`, `npm run build:openbone`, validate both example plans, run Three.js capture, quality preflight and storyboard generation.
3. Confirm the pinned `@openbone/three` version exists and builds. Keep dependency versions exact. Check whether npm lockfile convention is needed; add/commit lockfile if appropriate.
4. Verify the runtime bundle exports `OpenBoneObject3D`, and that object methods `setInput`, `play`, and `update` work as called.
5. Fix any remaining issues in rig visibility, coordinate mapping, scene parenting, state-machine input names, animation transitions and disposal.
6. Create one small original ToonForge rig using the OpenBone editor. Only commit it if it is original/owned and the owner wants it in the repository; do not copy third-party example artwork without checking its license.
7. Add a real browser integration test that loads the rig and captures at least two distinct timestamps. A test that only checks whether a JS bundle file exists is insufficient.
8. Verify frame-range and parallel chunk renders start each rig at local scene time zero and produce the same pose as sequential rendering.
9. Update PR #1 description as needed; it may lag behind the current branch changes.
10. Leave PR #1 as draft unless the owner explicitly says otherwise. Do not merge.

## OpenBone character configuration example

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

The rig source is served relative to the project root. Configured input names must exist in the selected state machine. For rigs without a state machine, use an `animations` map, e.g. `{"idle":"Idle","walk":"Walk","run":"Run"}`. Characters without `openbone.src` continue to use procedural 2D rendering. The 2D renderer does not load OpenBone rigs.

## Key files

- `src/director.mjs`: script-to-scene planning and generated choreography.
- `src/choreography.mjs`: deterministic cue sampling.
- `src/captions.mjs`: word caption timing.
- `scripts/import-timestamps.mjs`: timestamp ingestion.
- `src/renderer-three.mjs`: 3D environment, camera and optional OpenBone rig rendering.
- `src/renderer.mjs`: 2D fallback.
- `src/openbone-adapter.mjs`: OpenBone adapter and fixed-step updates.
- `scripts/build-openbone.mjs`: browser bundle builder.
- `src/quality.mjs`, `scripts/quality-check.mjs`: visual plan quality checks.
- `scripts/storyboard.mjs`: storyboard contact sheet.
- `tests/`: automated tests.

## Branch and ownership rules

- Keep work on `improve/rickclips-visuals-audio`.
- Keep `main` untouched; no merge without explicit permission.
- The old `feat/openbone-choreography` branch was previously requested for deletion, but it has not been deleted. Do not claim it was deleted; use a supported delete operation only if available and authorized.
- The user asked for a final handoff at this stopping point. Do not claim asynchronous/background work will continue after the session ends.
- At final response, report exact current branch SHA, PR link, CI state and known blockers.
