# Oriel: development plan

"Oriel" is a **working name** for a fictional waterfront residence. An oriel is a
bay window that projects from a wall. It gives the building its architecture
(each home has a bronze bay that pushes past the slab edge) and gives the site
its idea. Name, copy and unit data live in `client/src/data/` so they can be
replaced without touching scenes.

## 1. What was found

The project folder was empty (only `.claude/` settings). Node 24, npm 11 and
MySQL are installed; Blender and Docker are not. There is no existing
architecture to preserve.

## 2. The idea: light is the interface

People choosing a home ask "what is the light like?" Most property sites answer
with a photograph taken at the best minute of the day. Here the visitor moves
the sun. Scrolling the hero takes the building from first light to dusk while
the camera travels around it, with a real clock time attached. Later phases
reuse the same daylight rig for floor selection and interiors.

| Token      | Value     | Role                                             |
| ---------- | --------- | ------------------------------------------------ |
| Overcast   | `#D5DCDE` | Page ground, loading screen                      |
| Deep water | `#17303A` | Text, dark surfaces                              |
| Shuttering | `#8F9A9B` | Secondary text, inactive states                  |
| Bronze     | `#7B5A3A` | Available homes, primary action                  |
| Lamp       | `#F3C583` | Selected home, time marker, evening windows      |

Type: **Ysabeau**, one family. It has Garamond proportions without serifs, so it
can be quiet at text size and architectural at display size.

## 3. 3D assets

| Asset                     | Phase | Now                                                        | Final version needed from a 3D artist                     |
| ------------------------- | ----- | ---------------------------------------------------------- | --------------------------------------------------------- |
| `tower.hero.glb`          | 1     | **Placeholder**: generated geometry, real GLB, Draco       | Modelled tower, merged by material, < 3 MB                |
| `tower.explorer.glb`      | 1 → 3 | **Placeholder**: same source, one node per floor and home  | Same node names (contract below), < 5 MB                  |
| `trees.glb`               | 1     | **Placeholder**: generated branching trees, leaf cards     | Scanned or SpeedTree species with LODs                    |
| Apartment, one GLB per room | 4   | **Grey test rooms** built from the floor plan              | Furnished interior with baked lightmaps                   |
| `neighbourhood.glb`       | 5     | Not started                                                | Massing from survey or OpenStreetMap data                 |
| Surface textures          | 1     | Generated normal/roughness/colour maps, WebP               | Scanned concrete, stone, timber sets                      |
| Environment light         | 1     | Generated sky captured to a PMREM environment map          | HDRI set (dawn, noon, dusk) if photographic skies wanted  |

**Node contract.** This is what the generated placeholder contains. Real models
follow [MODEL-SPEC.md](MODEL-SPEC.md) and are converted by `npm run model`:

- `Floor_00` … `Floor_12`, `Roof`: one node per storey, `extras.floor`
- `Unit_0301` (floor 03, home 01): child of its floor, `extras.unit`
- Material names: `Concrete`, `Bronze`, `Glass`, `Timber`, `Interior`, `Foliage`,
  `Grass`, `Bark`, `Paving`, `Terrain`
- A `_BAKE` vertex attribute (sky visibility, lamp light, lamp switch-on point).
  This carries the baked shade and the evening windows

Units are metres, Y is up, the origin is at ground level in the plan centre, and
the main façade faces +Z.

## 4. Folder structure

```
real-estate/
├── docs/PLAN.md
├── package.json                 npm workspaces
├── client/
│   ├── pipeline/                build-time only: generates, textures, compresses GLBs
│   │   ├── geometry/            tower, interiors, trees
│   │   ├── textures/            tileable PBR maps
│   │   └── lib/                 mesh builder, glTF writer
│   ├── public/models, /draco    generated output
│   └── src/
│       ├── app/                 routes, layout
│       ├── data/                building specification, copy
│       ├── store/               zustand stores
│       ├── sections/            one folder per homepage section (DOM only)
│       ├── ui/                  shared interface components
│       ├── hooks/
│       └── three/
│           ├── core/            canvas, quality tiers, loading, errors, disposal
│           ├── daylight/        sun path, sky, environment, lighting
│           ├── cameras/         scroll rig, later orbit and first-person rigs
│           ├── materials/       glass, material tuning
│           ├── models/          GLB-backed components
│           ├── effects/         post-processing
│           └── scenes/          one composition per experience
└── server/                      phase 6: Express + MySQL
```

Rule: `sections/` never imports from `three/` except a scene; `three/` never
imports UI. They talk through stores.

## 5. How each 3D scene works

**Homepage (phases 1 and 5).** One canvas stands behind the whole page, and sections
take turns with it. Drawing stops while they cover it. See
[PHASE-5-PLAN.md](PHASE-5-PLAN.md).

**Hero (phase 1).** A pinned full-screen view. GSAP ScrollTrigger turns scroll
position into one number, 0 to 1. The camera rig samples a spline of authored
shots from it, and the daylight rig samples the sky, sun, fog and lamps from it.
Nothing in React re-renders while scrolling. Portrait screens have their own
shots.

**Explorer (phase 3).** `/homes`, `/homes/floor-6` and `/homes/0603` share one
canvas and load `tower.explorer.glb`. The address is the only record of what is
open, so links and the Back button work.

- *Opening a floor* lifts the storeys above it out of the picture. A storey's
  ceiling belongs to the storey above, so the plan you see is the real geometry.
- *Highlights.* Every vertex knows its floor or home, and a small uniform array
  lights or greys each one (`materials/parts.ts`). Materials stay shared.
- *Picking* uses one box per floor or home, measured from the model, rather than
  testing its triangles.
- *The drawing* beside the view is built from `data/building.ts`, so a building
  with other dimensions needs that file and `data/explorerViews.ts` updated.
- Availability and room counts are **sample data** in `data/homes.ts`.

**Interior (phase 4).** Room files loaded nearest first, sharing the explorer's
canvas. Visitors walk freely by keys, mouse or touch, kept inside by the outlines of the
rooms and façade; a guided tour follows smooth paths between nine stops. Items
open by marker, by clicking the thing itself or from a list. Each room file has its own
light maps, mixed for daylight or evening, and its own reflections. Full design in [INTERIOR-PLAN.md](INTERIOR-PLAN.md).

**Neighbourhood (phase 5).** Low-detail massing with the tower in place, and
camera moves to named destinations.

**Shared by all.** One canvas component with a WebGL check, error boundary,
context-loss handling, quality tiers, and paused rendering when off screen.
`qualityGovernor.ts` moves along a ladder of tiers and resolutions from measured
frame rate. When the graphics context is lost the scene is unmounted, and it is
built again on return, so shadows and reflections are always redrawn.

**Frame budget.** Reflections for the whole day are prepared while loading
(`EnvironmentLibrary`), never during scrolling. The shadow map and the water's
mirror image take alternate frames.

## 6. Phases

1. **Foundation and hero** (done): workspace, design tokens, 3D core, GLB pipeline,
   daylight rig, hero.
2. **Production model pipeline** (built; waiting for a real model): import, checks,
   light, model sets. See [PHASE-2-PLAN.md](PHASE-2-PLAN.md) and
   [MODEL-SPEC.md](MODEL-SPEC.md).
3. **Building explorer and floor selection** (done): orbit and zoom, floors that
   lift off, separated view, availability, home details, time of day.
4. **Interior experience** (milestones A to G done: floor plan, room files, the way
   in and out, walking, guided tour, clickable items, light, speed and accessibility;
   the finished rooms are still to be modelled). See
   [SHOW-HOME-PLAN.md](SHOW-HOME-PLAN.md), [INTERIOR-PLAN.md](INTERIOR-PLAN.md) and
   [INTERIOR-SPEC.md](INTERIOR-SPEC.md).
5. **Editorial sections** (milestones A to C of E built: shared 3D view, menu, footer, homes by their light, a page for each home, the building taken apart, shared places, about): featured
   homes, project showcase, neighbourhood, amenities, about, enquiry form, property
   pages. See [PHASE-5-PLAN.md](PHASE-5-PLAN.md).
6. **Backend**: Express API, MySQL schema and seed, enquiries, admin of
   availability; client moves from local data to the API.
7. **Hardening**: device testing, accessibility audit, bundle and texture
   budgets, deployment setup.

Each phase ends with a clean build, desktop and mobile checks, interaction
checks, and a report of what is done and what is pending.
