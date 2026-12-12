# ToonForge animation and OpenBone status

## Current character animation

The director generates a scene-local choreography track for each character. It uses visual prompts to choose walk or run when movement is described, converts blocking and end positions into movement cues, maps inferred poses and expressions to the character, and switches speaking on and off using dialogue intervals.

Example scene cue data:

    {
      "version": 1,
      "tracks": [{
        "characterId": "mira",
        "cues": [
          { "at": 0, "type": "animation", "name": "walk", "loop": true },
          { "at": 0, "type": "move", "position": [0.7, 0, -0.5], "duration": 2.4, "easing": "smooth" },
          { "at": 0, "type": "input", "name": "pose", "value": "point" },
          { "at": 0.4, "type": "input", "name": "talking", "value": true },
          { "at": 2.1, "type": "input", "name": "talking", "value": false },
          { "at": 2.5, "type": "expression", "value": "surprised" }
        ]
      }]
    }

Times are seconds from the beginning of the scene. Explicit tracks supplied in a script replace the generated defaults for those characters. Cue sampling is deterministic for arbitrary frame timestamps.

## OpenBone status

OpenBone is a separate, open-source 2D skeletal-animation runtime. Its official Three.js package is @openbone/three. The package exposes OpenBoneObject3D.from(...), update(dt), animation selection and named state-machine inputs. OpenBone is MIT-licensed.

Official references:
- https://openbone.io/packages/three/
- https://openbone.io/packages/runtime/
- https://github.com/UXCentury/open-bone

Important: the current ToonForge code does not yet load OpenBone documents. The choreography cue format used here is ToonForge's own lightweight adapter, not the OpenBone runtime. No .obone character rigs are bundled in this branch. The active characters are still drawn by ToonForge's procedural 2D renderer.

A complete OpenBone integration still needs original ToonForge rig assets, a pinned @openbone/three runtime bundle, rig loading and caching, cue-to-state-machine mapping, deterministic pre-roll or seeking for parallel chunks, and rendering tests at arbitrary frame timestamps. This project should not be described as having full skeletal OpenBone support until those checks pass.