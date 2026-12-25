# Mochi 3D architecture and MVP roadmap

## Platform decision

Use Unity 6 LTS, URP and C# for a native Android and iOS release. Keep
Electron and Three.js for the existing desktop app. If web delivery becomes
the primary goal, prioritize the Three.js implementation and defer Unity.
Validate one pet on real hardware before funding two production clients.

| Stack | Strength | Main cost |
| --- | --- | --- |
| Unity URP | Animation tooling, rig constraints and mobile quality controls | C# port of the simulation |
| Unreal | Cinematic authoring and animation tools | Mobile rendering and package size tuning |
| React Native + Filament | Native app UI and embedded PBR rendering | More custom animation and IK integration |
| Three.js | Reuses the desktop app and supports browsers | Custom rig controls and browser GPU testing |

## Asset pipeline

Keep one Blender master with a deform skeleton, facial shape keys, baked
clips and LODs. Export FBX for Unity and GLB for Three.js. Verify scale,
forward axis, bind pose, morph names, clip timing and paw contacts in both
clients. Start with four bone influences per vertex. Rebuild custom eye and
fur shaders in each renderer using shared texture maps.

Use a directional normal map and roughness variation for the coat. Add
hair cards around the ears, cheeks and tail. Compare zero, three and five
alpha-clipped fur shells in close-up. Reduce shell coverage first if
overdraw dominates GPU time. Use a glossy cornea, iris depth illusion,
animated pupils and localized roughness for the nose and paw pads.

## Movement and expression

Use a Generic quadruped rig in Unity. Blend idle, walk, trot and run by
speed and turn rate. Match gait phase and travel distance to footfalls.
Layer breathing, gaze, ear twitches and tail movement over the base pose.
Apply paw IK during stance and release it during swing. Use chain constraints
where a two-bone solver cannot represent the hind leg.

Drive blink, squint, cheek and jaw shapes independently of locomotion.
Map touches to body regions. A trusted head stroke can trigger a lean and
slow blink. Repeated unwanted contact should cause withdrawal.

## Simulation

Keep the rules in src/brain.js independent of rendering. Port them to pure
C# using shared JSON fixtures for identical input sequences. Replace DOM
class dependencies in src/renderer/pet3d.js with explicit pose parameters.

1. Update fullness, energy, happiness, affection, stress and curiosity on
   a 0–100 scale. Apply bounded elapsed UTC time on resume.
2. Derive mood from needs, personality and recent interactions.
3. Filter impossible actions, then score food, sleep, play and exploration
   at 2–5 Hz. Use cooldowns and minimum durations to prevent oscillation.
4. Execute the selected action through a hierarchical state machine.
   Eating progresses through approach, sniff, bite and recovery. Apply
   fullness once at the bite event. Sleep progresses through lying down,
   sleeping and waking. Play consumes energy and can lead to rest.
5. Save a versioned local snapshot with needs, timestamps, trust, favorite
   foods, toys and touch zones. Test interrupted actions, clock rollback,
   long absences and save migrations. Keep cloud sync optional.

## Proposed layout

```text
ArtSource/
  Blender/
  Textures/
  Exports/{FBX,GLB}/
unity/Assets/_Project/
  Art/Pets/Mochi/
  Animation/{Clips,Controllers,Masks,Rigs}/
  Shaders/{Fur,Eyes,Skin}/
  Scripts/{Simulation,Behavior,Animation,Interaction,Persistence,UI}/
  Data/{PetDefinitions,Personalities,Foods,Toys}/
  Prefabs/
  Scenes/
  Tests/
shared/{Schemas,Config,TestFixtures}/
src/renderer/
test/
```

## Delivery plan

Estimates assume one experienced developer, a suitable rigged model and
part-time art support. Custom animal creation requires separate scheduling.

| Phase | Weeks | Exit criterion |
| --- | --- | --- |
| Device prototype | 1 | Idle and walk on a mid-range phone with measured frame times |
| Appearance | 2 | Compare coat variants, eyes and contact shadows in close-up |
| Animation | 2 | Smooth transitions, planted paws, gaze and breathing |
| Interaction | 2 | Feed, pet, play and sleep from touch input |
| Intelligence | 1–2 | Stable decisions and persistent preferences |
| Product UI | 1–2 | Naming, onboarding, save and resume |
| Release testing | 2 | Sustained performance, battery and regression checks |

Target 30 FPS sustained (33.3 ms per frame) over a 20-minute session on
the chosen mid-range phone. Start with a 25k-triangle body and 2K maps.
Measure CPU and GPU time, memory, thermal throttling and shell overdraw
in both full-body and close-up views. Offer 60 FPS only on devices with
headroom. These are proposed targets, not benchmark results.

## Engine references

- [Unity Animation Rigging](https://docs.unity3d.com/6000.0/Documentation/Manual/com.unity.animation.rigging.html)
- [Unreal groom platform support](https://dev.epicgames.com/documentation/unreal-engine/groom-platform-support-in-unreal-engine)
- [React Native Filament](https://github.com/margelo/react-native-filament)
- [Three.js WebGPU renderer](https://threejs.org/manual/pages/webgpurenderer)
