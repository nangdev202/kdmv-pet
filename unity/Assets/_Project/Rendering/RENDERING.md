# Pet rendering for a transparent desktop window

Target: URP, D3D11, Linear colour space, mid-range PC GPU (RTX 3050 class).
The HLSL has been compiled against stand-ins for URP's functions, not inside Unity.
Timings below are estimates: measure with the Profiler and Frame Debugger.

## 0. Project settings

| Where | Setting |
|---|---|
| Player | Colour space Linear, D3D11 only, flip model off (`Tools > Desktop Pet > Apply Build Settings`) |
| URP Asset | MSAA 4x (fur coverage needs it), HDR off, render scale 1.0 |
| URP Asset, if you turn post-processing on | Alpha Processing on; if HDR is on, HDR Precision 64 Bits |
| URP Renderer | Depth Priming Disabled, Transparent Receive Shadows on |
| Camera | Solid colour (0,0,0,0), anti-aliasing "None" (MSAA does it; TAA and FXAA do not suit alpha) |
| Directional light | Soft shadows, shadow distance about 5 m, near plane of camera 0.1 |

## 1. Fur

| | Shells | Cards |
|---|---|---|
| Best for | Short, dense body coat | Tail, ear tufts, ruff, whiskers |
| Silhouette | Weak at grazing angles | Good |
| Cost | Redraws the mesh once per shell; overdraw | Few draws; authoring work |
| Sorting | None (opaque coverage) | None if coverage, hard if blended |

Use both: shells on the body, a few hundred card triangles where the outline matters.

**Shell setup** (`PetFurShell.shader`, `FurShells.cs`)
1. Give the furry surface its own material slot and make it the **last** submesh.
2. Material 1 on that slot: `KdmvPets/Skin SSS` (the undercoat, and the only shadow caster).
3. Make a `KdmvPets/Fur Shell` material and assign it to `FurShells`, with the renderer and a chest bone.
4. Paint `_LengthMask`: black on nose, eyes, lips and pads, grey on the face.

Start with 24 shells; 16 is fine at desktop-pet size. Unity's inspector warns about more
materials than submeshes: that is how the shells are drawn.

- **Sway:** shells are offset by `force * h^2`. The force is a damped spring driven by
  gravity, the bone's velocity and Perlin wind.
- **Root-to-tip AO:** `lerp(_RootAO, 1, h)`.
- **No sorting:** every shell writes depth. Partial coverage goes through `SV_Coverage`,
  with alpha written as 1.

**Shader Graph version** (if you prefer nodes): Lit or Unlit, Opaque, Alpha Clipping on, Two Sided off.
Vertex Position = `Position + Normal * Length * Layer + objectSpaceForce * Layer^2`.
Alpha = strand noise (Voronoi or a noise texture) minus `Layer`, passed through Dither.
Colour = `BaseMap * lerp(RootAO, 1, Layer)`. Shader Graph cannot write `SV_Coverage`, so edges are grainier.

**Cards:** Cull Off, flip the normal for back faces, use the same coverage code with the
card texture's alpha, and darken towards the root with vertex colour or V.

## 2. Subsurface scattering (`PetSkin.shader`)

Two cheap terms, both scaled by `_ThinMap`:
- **Wrap bleed:** reddish light just past the terminator.
- **Transmission:** light from behind, `pow(dot(V, -(L + N * distortion)), power)`. This is the glowing ear.

Paint `_ThinMap` about 1.0 on ear membranes, 0.6 on nose and pads, 0 elsewhere. A light
behind and above the pet is what makes it visible. Raise `_Smoothness` to about 0.7 for a
wet nose (use a separate material).

## 3. Eyes (`PetEye.shader`)

- One mesh per eye, iris projected from the front and centred at UV (0.5, 0.5).
- `_IrisDepth` shifts the iris under the cornea. Too much looks hollow: start at 0.06.
- The cornea adds Fresnel reflection, a tight sun highlight and a camera-following catchlight
  (on a desktop there is no room to reflect, and eyes without a highlight look dead).
- The wet rim is a UV ring on the lower half. If your eyelids do not sit on that circle,
  model a thin strip along the lower lid instead and give it a glossy material.
- Add a reflection probe with a soft indoor cubemap for better reflections.

## 4. Contact shadow (`ContactShadow.shader`, `ContactShadow.cs`)

1. Create a Quad, rotate X = 90, scale it to about 1.6 times the pet's footprint.
2. Assign a `KdmvPets/Contact Shadow` material, turn off its Cast Shadows, add `ContactShadow`.
3. Assign the pet root and four paw bones.

It outputs black with alpha only, so the rest of the desktop stays untouched. It combines
the real shadow with a blob under each paw that fades as the paw lifts.

If you use this quad as the floor collider for foot placement, give it its own layer, put
that layer in `PetRigDriver.floorLayers`, and remove it from
`ClickThroughController.solidLayers` and `PetInteractionController.petLayers`.
Otherwise the empty floor blocks clicks to the desktop.

## 5. Transparent window pitfalls

| Symptom | Cause | Fix |
|---|---|---|
| Light fringe on fur and soft edges | Premultiplied in linear light, composed by Windows in sRGB | Full Screen Pass Renderer Feature with `PremultiplyForDesktop`, After Rendering Post Processing, Fetch Color Buffer on |
| Bright or dark halo on a transparent material | Alpha channel blended with `SrcAlpha`, giving alpha squared | `Blend SrcAlpha OneMinusSrcAlpha, One OneMinusSrcAlpha`, or premultiplied `Blend One OneMinusSrcAlpha` |
| Desktop shows through the fur | `AlphaToMask On` stored fractional alpha in covered samples | `SV_Coverage` with alpha 1 (as here) |
| Black rectangle | No alpha in the colour target, or flip model on | HDR off or 64-bit; flip model off; test in a build |
| Bloom gives a washed-out haze | Bloom adds colour, not alpha | Turn bloom off; or keep it and leave `_GlowToAlpha` at 1 |
| Particles look chalky | Additive blend with no alpha | Use premultiplied particles that write some alpha |
| Fur sorting flicker | Blended shells | Opaque coverage, no blending |
| Shells z-fight the skin | Shell at height 0 | Start at layer 1/N |
| Shells vanish | Depth priming | Set Depth Priming to Disabled |
| Shimmering fur | Strands under a pixel | Lower `_Density`; keep MSAA on |

Check edges over both a white and a black window: halos hide on one of them.

## 6. Budget at 60 FPS (16.6 ms), estimates

| Item | Guide |
|---|---|
| Pet mesh | 15k to 30k triangles (24 shells of 20k is about 500k drawn) |
| Textures | 2K albedo, 1K masks |
| Fur | 2 to 4 ms in a small window; the main cost, grows with screen size |
| Everything else | under 2 ms |

A desktop pet runs all day: cap at 60, drop to 30 and 12 shells when idle or asleep.

## HDRP

The `.shader` files here are URP only. HDRP is in maintenance mode, so use URP unless you
already depend on HDRP. If you do:

- Fur: cards with the HDRP Hair shader; shells as a Lit Shader Graph with the recipe above.
- Skin: HDRP Lit, Subsurface Scattering material type with a Diffusion Profile.
- Eyes: HDRP's Eye shader graph.
- Contact shadow: Unlit Shader Graph with Shadow Matte, output black and use the matte as alpha.
- Alpha: set Color Buffer and Post Process buffer formats to R16G16B16A16.
- Premultiply fix: the same maths in a Custom Post Process, placed last.
