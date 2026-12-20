# Phase 2 plan: production model integration

**Status: approved, and steps 2.1–2.8 are built.** Still waiting for a real model.
The modelling brief for the artist is in [MODEL-SPEC.md](MODEL-SPEC.md).

## Results

The placeholder was stripped to what Blender would export (other material names,
no light data, lamps as Empties) and imported. Measured on the same M2 Mac at
1440 × 860, high quality:

| | Phase 1 | Now | Imported copy |
|---|---|---|---|
| Frame rate | 60 fps | 60 fps | 60 fps |
| Model textures in graphics memory | 122 MB | 70 MB | – |
| Picture compared with Phase 1 (average difference) | – | 0.5–1.1%, all from the new reflections | 0.5% by day before reflections changed |

What differs from the plan below:

- **Repeated tower parts are not instanced.** Each copy needs its own light, so
  they are merged. Repeated planting on the site is instanced.
- **The reduced tower is used on phones only.** The water still mirrors the full
  one, which already holds 60 fps.
- **The site limit is 900k drawn triangles, not 600k.** Today's 874k runs at 60.
- **Not tested:** a file exported by Blender itself, and real phones.

The rest of this document is the plan as approved.

## Summary

- There is **no professional source model**, so the placeholder tower stays and
  stays labelled.
- Phase 2 builds the route from a Blender file to the website, and proves it
  using the placeholder.
- A normal Blender export **does not work today**. It loads, but it turns black in
  shade and has no evening light. Fixing that is the core of this phase.
- The photorealistic result depends on a commissioned or supplied model. Code
  cannot produce it.

## 1. What the inspection found

### Models

| | `tower.hero` | `tower.explorer` | `site` |
|---|---|---|---|
| Size | 1.14 MB | 1.55 MB | 1.03 MB |
| Triangles | 194,110 | 194,110 | 109,186 (about 874,000 drawn) |
| Meshes | 6, merged by material | 223, by floor, home and material | 13 |
| Textures | 10 | 10 | 13 |
| Used now | Yes | No | Yes |

All three are marked as placeholders inside the file.

### Systems

| System | Keep | Must change for a real model |
|---|---|---|
| Loading | Draco, byte progress, memory release, error screens | File sizes and addresses are fixed in code |
| Materials | Glass, foliage and baked-light shaders | They act on four exact names (`Glass`, `Foliage`, `Grass`, `Terrain`) |
| Baked light | The three values: sky, lamp light, switch-on time | They exist only as a custom vertex attribute that Blender models don't have |
| Daylight | All of it | Glass reflects only sky, never the hills or quay |
| Camera | Spline, easing, portrait set | Positions are written for this exact building |
| Asset script | Compression, texture writing, ray-cast shading | `npm run assets` **would overwrite a real model** in the same folder |
| Placeholder notice | Wording and position | Always shown; it should follow the file's own flag |

The tower and site files also each contain their own copy of the concrete,
bronze and timber textures: nine duplicates, about 50 MB of graphics memory.

### Test: what a Blender export does today

I made a throwaway copy of the tower with typical artist material names and
without the custom light data, then loaded it in the production build:

| Time of day | Result |
|---|---|
| Morning | Shaded areas go black, glass turns opaque, balcony plants turn white |
| Dusk | The whole building is a black silhouette with no lit windows |

With the names corrected but the light data still missing, glass works again and
shade is still far too dark. So both problems need solving.

## 2. Required architectural assets

| Asset | How to get it | Needed for |
|---|---|---|
| Approved design: drawings, BIM or concept | **Client or architect** | Everything below |
| Tower model | **Commission** a Blender artist, using the specification | Photorealistic hero |
| Site and landscape | Commission with the tower, or a second stage | Photorealistic hero |
| Concrete, bronze, timber and stone textures | **Source** scanned sets; bronze matched to a sample | Tower, site |
| Trees and planting | **Source** licensed plants with reduced versions | Site |
| Furniture seen through windows | **Source** or commission; low detail | Tower |
| Show apartment | Commission | Interior phase, later |
| Photographic skies (HDRI) | Optional; the generated sky works at every hour, an HDRI covers one | – |

**Where the tower can come from**

| Route | Result | Main risk |
|---|---|---|
| A. Commission an architectural visualisation artist (recommended) | The actual design, at the quality you want | Needs an approved design first |
| B. Buy a stock building and adapt it | Good detail, quickly | Not your building. The licence must allow public web use, and stock files are rarely split by floor and home |
| C. I build an improved version with Blender scripts | Better placeholder: chamfers, real doors, designed rear | Still not architect-designed and still labelled as a placeholder. Needs Blender, which is not installed |

## 3. Recommended GLB structure

One source model, from which the pipeline makes several files:

```
assets/source/tower.glb          from the artist, never edited, never published
        │  npm run model
        ▼
client/public/models/
├── placeholder/                 what exists today, kept as a working fallback
└── production/
    ├── tower.hero.glb           merged by material, up to 450k triangles
    ├── tower.hero.low.glb       up to 120k: phones and the water reflection
    ├── tower.explorer.glb       one node per floor, home and part
    ├── site.glb
    └── manifest.json            sizes, bounds, counts, placeholder flag, revision
```

Inside, floors contain homes, and homes contain façade, glass, balcony, interior
and lamps. Full tree: specification, section 4.

I also tested the explorer file in the hero. Its 223 separate parts ran at the
same 60 fps as the merged file. If that holds for the real model, the two files
can become one.

## 4. Blender workflow

Specification, section 9. The two review points matter most:

1. **Blockout**, before any detail, checks proportion against the drawings.
2. **One finished bay**, before the other floors, proves materials, glass, light
   masks and frame rate on the real website. Problems cost little here and a lot
   after 34 homes have been built.

## 5. Materials and textures

- **Roles, not names.** Materials are matched by prefix (`CON_`, `MTL_`, `GLS_`
  and so on). Today's names keep working. Unknown names get a safe default and a
  warning instead of rendering black.
- **Artist's values are kept.** The pipeline changes size and format, never colour
  or roughness.
- **Baked light in two forms.** Detailed masks from Blender for the final model.
  For drafts, the existing ray-caster calculates a simpler version, so any model
  looks right on first import.
- **Evening light.** The pipeline reads lamp positions and gives every home its own
  switch-on time, as now.
- **Better reflections.** Capture the hills, quay and water into the reflections,
  along with the sky. This is the largest realism gain for glass and bronze, and
  it replaces nothing in the grading pass.
- **Post-processing stays as it is.** No ambient-occlusion filter, sharpening or
  extra bloom.

## 6. Optimisation

| Step | Purpose |
|---|---|
| Check names, scale, limits and materials; stop with clear messages | Faults found at import, not on screen |
| Remove unused data, weld, merge by material | Fewer draw calls |
| Keep repeated parts as instances | Smaller file |
| Make the reduced version, then check it by eye | Phones and reflection |
| Share textures between tower and site | Saves about 50 MB of graphics memory now |
| Resize: 2K for concrete and bronze, 1K for the rest, 1K for everything on phones | Memory |
| WebP textures, Draco geometry | Download size |

**KTX2 textures are deliberately not assumed.** They use about a quarter of the
graphics memory but usually download larger. I would decide using the real
textures. The encoder is a separate tool that isn't installed, and I'd ask first.

## 7. Integration steps

| Step | Work | Done when |
|---|---|---|
| 2.1 | Version control; move the placeholder to its own folder; protect real models from `npm run assets` | Hero unchanged, pixel comparison under 1% |
| 2.2 | `npm run model`: import, check, optimise, write manifest | Faulty test files produce the right messages |
| 2.3 | Material roles and safe defaults | The failing test above renders correctly |
| 2.4 | Light masks, plus calculated light for drafts | Same test matches today's picture by day and at dusk |
| 2.5 | Manifest loading, reduced model, notice driven by the file, `?model=` for side-by-side review | Both sets load; a missing production file falls back to the placeholder |
| 2.6 | Camera positions as data; review cameras file for the artist | Hero path unchanged |
| 2.7 | Surroundings in reflections, shared textures | 60 fps held at every quality level |
| 2.8 | Full regression: FPS, context loss, tablet, accessibility | Same results as Phase 1 |

**The proof** is a round trip: strip the placeholder to what Blender would export,
send it through the new pipeline, and compare it with today's hero. It must look
the same. I'd also like to run one file exported from Blender itself, which needs
Blender or a sample from the artist.

When a real model arrives: import the blockout, then the finished bay, then the
full building. You approve each one. The placeholder stays available throughout.

## 8. Expected performance

**Measured** on an M2 Mac at 1440 × 860, production build, scrolling the hero:

| Tower | High quality | Medium quality |
|---|---|---|
| 194k triangles (today) | 60 fps | 60 fps |
| 194k in 223 parts | 60 fps | – |
| 446k | 60 fps | – |
| 776k | 56 fps | 58–60 fps |
| 3.1 million | 42 fps | – |

These copies have extra triangles but today's materials and textures, so they
test geometry only.

**Estimated**, to be replaced by measurements when real files exist:

| | Today | Production target |
|---|---|---|
| Hero download, desktop | 2.2 MB | 8 MB or less |
| Hero download, phone | 2.2 MB | 4 MB or less |
| Texture memory, desktop | About 120 MB | 250 MB or less |
| Texture memory, phone | About 120 MB | 120 MB or less |
| Frame rate, desktop | 60 fps | 60 fps |

The longer download is the main cost to visitors. The reduced model can load
first, with full detail replacing it.

## 9. Risks

| Risk | Response |
|---|---|
| No approved design | Pipeline work can go ahead; detailed modelling should not |
| Model arrives over budget | Checked at the blockout and bay reviews |
| Real phones are still untested | Test 2.5 on at least one iPhone and one Android phone |
| Building differs from the placeholder | Cameras, site ground, number of homes and copy must be revised together |
| Project has no version history | Step 2.1 |

## 10. Decisions needed

1. **Approve steps 2.1–2.8?** They don't change how the hero looks, apart from
   better reflections in 2.7.
2. **Where will the model come from:** route A, B or C?
3. **Is there an approved design** or any drawings? If not, should the current
   Oriel concept be the brief?
4. **Phase numbers** (still open)**.** The original plan had the interactive building explorer as
   Phase 2. I suggest it becomes Phase 3 and the later phases each move by one.
5. **May I create a local git repository?** It stays on this computer.
