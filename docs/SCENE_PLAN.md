# Scene-plan reference

A plan is a JSON object with global `fps`, `width`, `height`, optional `style`, and an ordered `scenes` array.

```json
{
  "title": "Example",
  "style": "rickclips",
  "fps": 24,
  "width": 540,
  "height": 960,
  "scenes": [
    {
      "id": "opening",
      "duration": 4,
      "environment": { "type": "forest", "sky": "#35485b", "ground": "#596b55" },
      "camera": {
        "from": [4, 3.5, 9],
        "to": [0, 1.3, 0],
        "endFrom": [2.5, 3, 7],
        "endTo": [0, 1.3, 0],
        "duration": 4,
        "fov": 42
      },
      "characters": [
        {
          "id": "hero",
          "position": [0, 0, 0],
          "endPosition": [1, 0, -1],
          "travelDuration": 3,
          "action": "walk",
          "pose": "idle",
          "look": 0.2,
          "expression": "curious",
          "shirt": "#b95748",
          "skin": "#f1d7bd",
          "speech": [{ "start": 0.4, "end": 3.6 }]
        }
      ],
      "props": [{ "type": "crate", "position": [-2, 0, -1] }],
      "captions": [{ "start": 0.4, "end": 2.2, "text": "A CAPTION WITH TIMING" }],
      "sounds": [{ "time": 1.1, "file": "../audio/impact.wav", "volume": 0.8 }],
      "transition": { "duration": 0.25 }
    }
  ]
}
```

## Global fields

| Field | Meaning |
|---|---|
| `fps` | Frames per second (1-60); default 24. |
| `width`, `height` | Output dimensions; default 540x960. For alternate aspect ratio use `--format 9:16` or `--format 16:9`. |
| `style` / `stylePreset` | Visual preset: `default`, `rickclips`, `scifi_comedy`, or `noir`. Styles change look without changing the scene contract. |
| `renderer` | Optional default renderer for scenes: `2d` or `three`. A scene's own `renderer` overrides it. Parallel chunking splits at renderer boundaries. |
| `scenes` | Ordered list of scenes. Each scene begins when the prior scene ends. |

## Scene fields

| Field | Meaning |
|---|---|
| `id` | Stable scene ID. |
| `renderer` | Optional `2d` or `three` override for this scene. Allows mixing renderers in one video. |
| `duration` | Scene duration in seconds. Must be greater than zero. |
| `environment.type` | `forest`, `street`, `room`, or `studio` (default procedural outdoor set). `sky`, `ground`, and `wall` are colour overrides. |
| `environment.background` | Optional image path (SVG/PNG/JPEG/WebP/GIF/AVIF) resolved from the repository root. Replaces the procedural set as a full-frame backdrop; props still layer in 3D. |
| `lighting` | Mood preset (`day`, `night`, `dusk`, `dawn`, `golden`, `neon`, `noir`, `horror`, `cozy`, `storm`, `sci_fi`) or an object with `ambient`, `key`, `keyStrength`, `tint`, `vignette`, `fog`. |
| `camera.from`, `camera.to` | Camera position and look-at target as `[x,y,z]`. |
| `camera.endFrom`, `camera.endTo` | Optional ending position and target for smooth movement. |
| `camera.duration` | Seconds over which the camera travels. |
| `camera.fov` | Vertical field of view in degrees; default 42. |
| `camera.drift` | Optional small continuous camera drift (default 0.04; set 0 for a locked-off shot). |
| `camera.roll` | Dutch-angle roll in radians. |
| `camera.orbit` | Orbit the camera around the target by this many radians over the camera duration. |
| `camera.shake` | Handheld shake amplitude in world units. |
| `characters` | Characters present in the scene. IDs are required. |
| `props` | Procedural props: `crate`, `bench`, `streetlamp`, `tree`, `sign`, `table`, `portal`, `router`, `flask`, `tv`, `desk`, `fence`, `gun`, `car`, and `door`. Each takes `position`; some accept `color`, `scale`, or `worldHeight`. A prop may instead set `sprite` (image path) to render as a depth-sorted billboard, or `gltf` (`{ "src": "assets/props/x.glb", "worldHeight": 1 }`) to load a 3D model in the Three.js renderer. |
| `captions` | Relative scene-time intervals with `start`, `end`, and `text`. They are drawn near the bottom safe area. |
| `sounds` | Relative scene-time cues: `time`, `file`, and optional `volume` (0-2). Sound files are mixed into the final MP4. |
| `transition.duration` | Fade-to-dark duration at scene changes; default 0.2 seconds. |
| `broll` | Optional boolean; visual-only cutaway. Set automatically for `B-ROLL` script lines and dialogue-free scenes with no characters. |

## Character fields

| Field | Meaning |
|---|---|
| `id` | Stable reusable character identifier. |
| `position` | Start position `[x,y,z]`; default `[0,0,0]`. |
| `endPosition` | Optional movement destination. |
| `travelDuration` | Seconds to reach `endPosition`; default 2.5. |
| `action` | `idle`, `walk`, or `run`. |
| `pose` | Acting pose: `idle`, `wave`, `point`, `think`, `celebrate`, or `sit`. |
| `look` | Horizontal look direction (-1 to 1). |
| `expression` | Face pose label; supported prototype values include `neutral`, `happy`, `curious`, `angry`, `sad`, `scared`, `excited`, `surprised`, and `sleepy`. |
| `shirt`, `pants`, `skin`, `hairColor` | Appearance colours. |
| `hair` / `hairStyle` | Hair shape: `short`, `spiky`, `long`, `bob`, or `none`. |
| `accessory` | Optional: `glasses`, `antenna`, `headphones`, `beard`, `hat`, `cap`, or `none`. |
| `bodyType` | Optional build: `normal`, `round`, `tall`, or `small`. |
| `accent` | Accessory colour. |
| `holding` | Optional held item drawn in the hand: `gun`, `flashlight`, or `phone`. |
| `sprite` | Optional character image path; replaces the vector character. |
| `gltf` | Optional 3D model (Three.js renderer only): `{ "src": "assets/characters/rick.glb", "worldHeight": 1.5, "animations": { "idle": "Idle", "walk": "Walk", "run": "Run", "talk": "Talking", "point": "Point", "shocked": "Shocked" } }`. Models are cloned per character, auto-scaled to `worldHeight`, grounded at y=0, and animated deterministically from scene time. Generate the bundled rig with `node scripts/generate-rick-glb.mjs`. |
| `headScale`, `widthScale`, `heightScale` | Fine-tune the drawn proportions (default 1). |
| `speech` | Array of `{ "start": seconds, "end": seconds }` intervals relative to the scene. Mouth movement is active only during these intervals. |
| `speaking` | Optional boolean to keep the mouth active for the entire scene. `speech` intervals take precedence. |
| `autoSpeak` | Set `false` to turn off fallback idle mouth motion when no explicit speaking setting is given. |

Mouth movement is a visual cue, not phoneme-level lip-sync. The current scene contract accepts manually prepared timing intervals; `src/script-to-plan-cli.mjs` can generate starter timings from a simple script, and later work can add Whisper/forced alignment for tighter word timing.
