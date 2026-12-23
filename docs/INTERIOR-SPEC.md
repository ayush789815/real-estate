# Interior modelling specification

For the artist producing the show home. It adds to
[MODEL-SPEC.md](MODEL-SPEC.md): units, axes, naming characters, material
prefixes, texture rules, licences and export settings are the same and are not
repeated here.

**Status: draft 4.** Floor plan P1 is accepted and the import is built: run
`npm run rooms -- --check` on any file to see whether it fits this document.
Start detailed modelling only after the interior design is approved.

## 1. The space

Follow [SHOW-HOME-PLAN.md](SHOW-HOME-PLAN.md). Exact coordinates of
every wall, door, window and piece of furniture are in
[cornerBay.ts](../client/src/data/apartments/cornerBay.ts), in metres.

| | Value |
|---|---|
| Home to model | 0603, at its real place in the building. Finished floor at 22.2 m |
| Plan to Blender | Plan X = Blender X. Plan Z = Blender **−Y**. Height = Blender Z |
| Clear height | 3.06 m. Lowered ceilings no lower than 2.7 m |
| Ceilings | At least 15 mm below the slab above. In the living room's bay, no higher than 2.96 m above the floor, because the façade's bronze lining hangs lower there. Close the step between the two heights |
| Balcony | Frameless glass railing, 1.05 m high |
| View | Harbour and hills, supplied live by the website. **Don't model or paint it** |

## 2. Style: modern European luxury

Calm, warm and precise. Every room uses the same small set of materials.

| Material | Where |
|---|---|
| Natural oak, wide boards, matt | Floors except bathrooms; kitchen cabinets; wall panels |
| Walnut | Accents only: coffee table, desk, shelves, one bedroom |
| White marble, grey and taupe veins | Kitchen island, worktop and splashback; coffee table |
| Travertine, honed | All walls and floors of both bathrooms; entrance console |
| Ivory plaster, very slightly uneven | Walls and ceilings |
| Wool, linen and bouclé in ivory, beige, taupe | Upholstery, curtains, rugs, bedding |
| **Brushed brass** | The only metal inside: taps, handles, lamps, table legs |
| Dark bronze | Window frames and railings, as on the building |

- Marble veins continue across joints; the island's sides fold down from its top.
- Light comes from hidden strips, small recessed spots and a few beautiful lamps,
  about 2700 K.
- Appliances may be steel and black glass. No other metal, and little brass.

| Room | Its own character |
|---|---|
| Master bedroom | Channelled upholstered headboard across the wall, oak panels, hidden light |
| Bedroom 2 | Textured plaster, low oak headboard, a woven wall piece |
| Bedroom 3 | Walnut and deeper taupe, fabric wall panel, a reading corner feel |

The reference pictures show mood only. Don't copy a recognisable product, artwork
or design. Their tall windows, gardens and classical mouldings don't apply here.

## 3. Files

| File | Rooms inside | Triangles |
|---|---|---|
| `foyer.glb` | `Foyer`, `Hall` | 25,000 |
| `living.glb` | `Living`, `Dining` | 120,000 |
| `kitchen.glb` | `Kitchen` | 85,000 |
| `master.glb` | `Master`, `Dressing` | 110,000 |
| `master_bath.glb` | `MasterBath` | 60,000 |
| `bedroom2.glb` | `Bedroom2` | 50,000 |
| `bedroom3.glb` | `Bedroom3` | 50,000 |
| `common_bath.glb` | `CommonBath` | 30,000 |
| `utility.glb` | `Utility` | 10,000 |
| `balcony.glb` | `Balcony`, `MasterBalcony` | 40,000 |
| `shell.glb` | Inner doors, frames, `Collision` | 20,000 |
| **Total** | | **600,000** |

The most that can be seen at once, from the open living space, is about 300,000.

Each room file holds everything seen inside that room, including the inner faces
of its walls, floor, ceiling and windows. All files share the building's origin,
so they line up without moving anything, and no file repeats another's surfaces.

Inside, the website hides the building's own version of the home and keeps only
its **window frames and screens** (`MTL_` materials). The room files supply
everything else, including the glass, so leave those frames out of them.

## 4. Names

```
Master                            exactly as in the floor plan data
├── Master_Walls, Master_Floor, Master_Ceiling
├── Item_Master_Bed               one Empty per clickable thing
│   ├── Bed_Frame, Bed_Mattress, Bed_Cover, Bed_Pillow_1 …
├── Item_Dressing_Wardrobe
│   └── Wardrobe_Door_1 …         separate if it should open
├── View_Master_Main              camera position and direction, 1.6 m high
├── View_Master_Tour              optional: where the guided tour stops in this room
├── Hotspot_Master_Bed            where its button floats
└── Lamp_Master_Pendant_1         light positions
```

- Furniture on the plan is named `Item_` plus its `id`, such as
  `Item_Kitchen_Refrigerator`.
- Inner doors are in `shell.glb`: `Door_Hall_Bedroom2`, named like the plan's
  doorways, with the origin at the hinge. Pocket doors slide along X.
- `Collision` is one simple closed shape per wall and large item: boxes, no
  detail, under 2,000 triangles in all. Start each at the floor and make it at
  least 0.35 m high: the site cuts it at 0.31, 0.93 and 1.43 m, so anything
  lower can be walked through. Leave doorways open.

## 5. Rooms

**Bold** items are clickable.

| Room | Contents |
|---|---|
| Foyer, hall | **Console** and mirror, **cupboards** with flush doors, wall lights, framed art, front door, hidden ceiling light |
| Living | **Sofa**, **armchair**, **coffee table**, rug, **television** as a separate screen on a **feature wall** with storage, **bay window seat**, curtains, **artwork**, floor lamp, plant |
| Dining | **Table**, six chairs, **pendants**, centrepiece |
| Kitchen | **Island** with **sink and tap** and a **dishwasher** front, four stools, **cabinets**, **refrigerator**, **oven**, **microwave**, **hob** and extractor, marble splashback, light under the wall cabinets, two pendants |
| Master bedroom | **King bed**: frame, mattress, cover, throw, pillows, channelled headboard; **bedside tables** with **pendants**; armchair, rug, sheer and heavy **curtains**, artwork |
| Dressing | Full-height **wardrobe** with opening doors, **dressing table**, mirror, stool, hidden light |
| Master bathroom | **Freestanding bath** with floor tap and a flat `Water` surface; **walk-in shower** in glass with hinges, seals and drain; **double vanity**; **mirror** as one flat plane named `Mirror`; **toilet**; towels |
| Bedroom 2 | **Queen bed**, bedside tables and lamps, **wardrobe**, **desk** and chair, curtains, wall piece, rug |
| Bedroom 3 | **Double bed**, bedside tables and lamps, **wardrobe**, desk and chair, curtains, artwork, rug |
| Common bathroom | **Shower**, **vanity** and mirror, **toilet**, shelf |
| Utility | **Washer and dryer**, sink, worktop, shelves |
| Balconies | **Lounge chairs**, table, **lounger**, planters, glass railing, stone or timber deck with drainage gaps, wall lights |

Artwork, books and screens must be original or licensed. No brand names or
recognisable appliance designs without permission.

## 6. Detail

Visitors can stand 0.5 m from anything, so this needs finer modelling than the
façade.

- Bevel every edge that catches light, 1–3 mm on cabinets and stone.
- Fabric: modelled seams, piping, folds and slight sag. No sharp cushion corners.
- Cabinets: real 3 mm gaps, real door thickness, visible shadow gap at the floor.
- Model handles, hinges, taps, sockets, switches, skirting and door frames.
- Skirting at least 15 mm deep, and a shadow gap or cornice at the ceiling. Where
  paper-thin walls meet a floor directly, sunlight draws a fine bright line.
- Sliding doors stand open behind the fixed glass on their wider side.
- Nothing floats or sinks. Curtains have real thickness at the hem.
- Rooms look cared for and lived in, but not cluttered.

**Extra prefixes.** `MIR_` mirrors, `WAT_` water, `SCR_` screens. The master
bathroom's mirror shows a true mirror image on the website, so make it one flat
plane with nothing modelled behind it.

**Textures.** About 1,000 px per metre on stone, timber and fabric seen up close;
500 px elsewhere. Phones show pictures at 1024 px at most; the website
reduces them by itself, so deliver one version. At most 24 materials in the whole home, shared between rooms.
Marble and travertine need a source at least 2.4 m across, so they don't visibly
repeat.

## 7. Light bakes

Three per file, on the second UV map (`Light`), from Cycles, without noise. Bake
**light only, with no surface colour**. Name them `<file>_sky.png` and so on.

| Bake | Scene lighting |
|---|---|
| `sky` | Even white sky through the windows. No sun, no lamps |
| `sun` | The daytime sun, **bounced light only** |
| `lamps` | All lamps and strips. No sky, no sun |

- The website combines them: sky and sun by day, lamps and a little sky in the
  evening.
- Import [interior-sun.glb](interior-sun.glb) for the sun's direction: 10:30,
  34° high, 27° east of south. Direct sun and its shadows are live on the
  website, so leave them out.
- 2048 px for living, kitchen and master; 1024 px for the others. Square, all
  three the same size, 16-bit PNG, saved as `Non-Color` data without a view
  transform.
- Nothing may be brighter than white in the picture. If a bake needs a different
  strength to fit, write it in `strength.json` beside the pictures: 4 means four
  times brighter than true, 0.25 means a quarter.

  ```json
  { "master": { "sun": 4, "lamps": 0.25 } }
  ```
- Curtains and inner doors open, exactly as they stand in the model. Sheer
  curtains must let light through in the bake.

Put the pictures in a `light` folder beside the room files. The import checks
them, packs all three into one small file and reports anything wrong. A room
delivered without them gets simple light, so shapes can be reviewed first. The
website keeps one average colour per bake, not coloured light from single objects.

## 8. Order of work

1. Plain shapes for the whole home, to check proportion and walking routes.
2. **The master bedroom, completely finished**, reviewed on the real website.
3. Kitchen and living room, which are always seen together.
4. Bathrooms, bedrooms 2 and 3, foyer, utility, balconies.
5. Reference renders from every `View_` position, day and evening.

## 9. Accepted when

- Every item listed for the room is present, named and separate.
- Dimensions match the approved plan; furniture is real size.
- Triangles, materials and texture sizes are inside the limits.
- Light maps show no seams, splotches or leaks at corners.
- The website matches the reference renders, day and evening.
- Close views at 0.5 m hold up for the bed, island, bath and sofa.
- Every third-party model, texture and artwork is listed in `LICENCES.md`.
- The client has approved it.
