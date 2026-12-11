# Open-source project research

Research checked against repository metadata and selected source files on 11 December 2026. The repositories are useful references, not drop-in dependencies. ToonForge currently contains no copied application code or bundled third-party media from them.

## `NurMohammadDuari/ricksclips-animation-skill`

Source: <https://github.com/NurMohammadDuari/ricksclips-animation-skill>

- GitHub reports **CC BY 4.0** for the repository. The repository README also states that the skill may be remixed and shipped commercially with attribution to Nur Mohammad Duari (Viral Shorts by CB) and a link to the licence.
- The source tree is much larger than a small animation starter; GitHub reports a repository size close to 1 GB. The README describes `film.json` as the episode-level source of truth and `tools/film_plan.py` as a baker/quality gate. The renderer reads baked camera and character-performance data rather than inferring every frame from scratch.
- The checked source shows a Three.js r165 browser renderer driven by Playwright (the template `package.json` lists Playwright `^1.65.1`), a Python planning stage, a vector-drawn 2D character package, and an optional Blender look pass. The automation helper `autofilm.py` classifies words into settings, cast, props, and actions, then writes editable scene modules and a film plan. A separate `render_gpu.mjs` documents a measured GPU path: on the maintainer's Windows 10 / Ryzen 9 3900X / RTX 2070 SUPER test machine, full-resolution frames were reported around 0.55–0.9 seconds compared with 4.7 seconds on the software WebGL path. That is a maintainer hardware measurement, not a prediction for GitHub-hosted CPU runners.
- The measured quality gates (camera travel/rest, framing, caption safe bands, story visibility, acting, props, and effects) are a valuable design idea. ToonForge should implement its own compact validation rules, not copy the large measured-reference dataset.
- The repository README explicitly excludes reference videos, music, SFX, and BlenderKit assets from its licence statement. Check each asset's own terms before use. CC BY 4.0 attribution does not grant rights to unrelated third-party media.

## `Auracontent/studio-anime`

Source: <https://github.com/Auracontent/studio-anime>

- GitHub metadata reports **no repository licence**. Treat its code and generated assets as all-rights-reserved unless the owner provides permission; do not copy or redistribute its implementation.
- The README describes a workflow where an AI assistant prepares the episode and a headless Three.js renderer performs deterministic frame rendering. The source package uses Playwright and Three.js, with a `tools/render.mjs` frame renderer (supports arbitrary frame ranges and resume) and a separate FFmpeg finishing script. The browser renderer serves the engine and per-episode web assets through a local HTTP server.
- Its workflow has a `CHUNKS` setting and a multi-stage pipeline. The checked workflow sets `CHUNKS: 12` and uses a 12-entry matrix. Each job computes its inclusive frame range, renders only that slice, and uploads a short-lived frame artifact (one-day retention). The finish job downloads matching frame artifacts with `merge-multiple: true`, then calls `tools/finish.sh` for sound, subtitles, encoding, and QA. This is evidence of a 12-way chunked rendering pipeline in that repository, not confirmation of the separate TikTok demo's eight-slice implementation.
- Useful architecture concepts to study without copying: render jobs as independent frame ranges, collect their outputs, stitch in chronological order, and do sound/captions/normalisation after visual chunks are complete. The workflow also references external credentials and publishing services; ToonForge will not require these for rendering.

## `thuann-vn/claude-3d-animated-shorts`

Source: <https://github.com/thuann-vn/claude-3d-animated-shorts>

- GitHub metadata reports an **MIT** repository licence. The checked `LICENSE` identifies `thuann-vn` as copyright holder of the 3D engine, characters, sets, and skill, and `mromidev` for the original workflow code. Preserve those notices if code is reused.
- The project is Three.js-based with rigged 3D characters, a Mixamo skeleton, toon shading/rim lights, a world builder, and a post-processing stack (the README names ACES grading, bloom, depth of field, SMAA, and ambient occlusion).
- Its README identifies Kenney Furniture Kit and KayKit Furniture Bits as CC0 assets, but says the Mixamo Xbot and horse models are fetched separately and are not included. Third-party assets retain their own licences. Do not treat the project MIT licence as a blanket licence for fetched models, fonts, or textures.
- This repo is a useful source of modular rig and art-direction ideas. Its render command is local Chromium/Puppeteer-based; the README does not claim a complete GitHub Actions rendering service.

## ToonForge decisions

1. Keep the episode contract (`scene plan JSON`) separate from the visual renderer so a future planner can be replaced without rewriting the rendering backend.
2. Start with a small deterministic software-projection renderer and procedural content. This avoids downloading heavy models and makes the first prototype runnable on CPU-only machines. Upgrade to a Three.js or Blender backend once the scene-plan contract, render timings, and resource requirements are measured.
3. Render short clips first. For long-form video, add chunking only after benchmarking a single clip; each chunk must use the same baked timeline, camera/performance evaluation, frame numbering, and fixed output settings to avoid visual seams.
4. Keep narration and visual generation separate. Audio is muxed after frame rendering; caption and mouth timings are explicit scene-plan data in the prototype. Automatic speech recognition and LLM-based scene planning are later modules, not hidden dependencies of the renderer.
5. Use only project-owned procedural assets by default. Track every added model, font, texture, music track, and SFX in `ASSET_CREDITS.md` with the exact licence and attribution requirement.

## Runner and quota constraints

GitHub's current documentation says standard `ubuntu-latest` runners for private repositories have 2 CPUs, 8 GB RAM, and 14 GB SSD. The equivalent public-repository standard runner is 4 CPUs and 16 GB RAM. Private-repository jobs consume the account's included compute usage and can be billed after that allowance is exhausted. The GitHub Free limits table currently lists $12 USD of included compute usage and 500 MB of artifact storage. The workflow retains each output artifact for 7 days to reduce storage pressure. These limits can change, so check the linked documentation and account billing settings before frequent or long renders.

- <https://docs.github.com/en/actions/concepts/billing-and-usage>
- <https://docs.github.com/en/actions/reference/runners/github-hosted-runners>
- <https://docs.github.com/en/actions/reference/limits>
- <https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository>
