# ToonForge animation and OpenBone status

## Current character animation

The director generates a scene-local choreography track for each character. Visual prompts infer movement such as walk/run, positions and blocking, poses, expressions and speaking intervals. Explicit tracks override generated defaults for the relevant character. Choreography is sampled deterministically at arbitrary frame timestamps.

## Optional OpenBone runtime integration

ToonForge now has an initial optional integration with the official \`@openbone/three\` runtime. Characters with an \`openbone.src\` field are loaded into the Three.js scene as skeletal objects. Characters without this field continue to use ToonForge's procedural 2D renderer. The browser bundle is built locally with \`npm run build:openbone\`.

The adapter maps configured ToonForge action state into only the input names explicitly provided in each character's \`openbone.inputs\` map. Rigs without a state machine can use an \`animations\` map. Audio and document scripts are disabled during rendering. Artboards are scaled to a target world height, with optional scale and offset overrides.

The renderer uses fixed 1/60-second pre-roll from scene time zero so that separate frame-range render workers can reproduce the same rig pose. Each frame must update the rig before the WebGL scene is rendered.

## Limitations — do not overstate support

This is an initial runtime bridge, not a fully validated character pipeline. No original ToonForge .obone character rig is bundled. The integration still needs a real rig to be loaded and visually checked in Chromium, verified state-machine input names, reviewed coordinate mapping/scale/depth ordering, a browser test capturing multiple timestamps, and sequential-vs-parallel frame comparison.

## Setup

\`\`\`bash
npm install
npm run build:openbone
npm test
\`\`\`

## Example

\`\`\`json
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
\`\`\`

The source path is relative to the ToonForge project root. Input names must exist in the selected state machine. For rigs without a state machine, use \`animations\`, for example \`{"idle":"Idle","walk":"Walk","run":"Run"}\`.

Official references:
- https://openbone.io/packages/three/
- https://openbone.io/packages/runtime/
- https://github.com/UXCentury/open-bone/
