# Interior modelling specification

For the artist producing the show home. It adds to
[MODEL-SPEC.md](MODEL-SPEC.md): units, axes, naming characters, material
prefixes, texture rules, licences and export settings are the same and are not
repeated here.

**Status: draft.** The import and checks for apartments are not built yet. Don't
start detailed modelling before the floor plan and interior design are approved.

## 1. The space

| | Value, from the current placeholder building |
|---|---|
| Suggested home | 0603, sixth floor, corner |
| Size | 11 m × 15 m, walls included |
| Clear height | 3.06 m. Lowered ceilings no lower than 2.7 m |
| Glass | Full height to the south, turning the corner; smaller windows to the north |
| Bronze bay | 3.3 m wide, 2.8 m deep, in the south front |
| Balcony | 1.7 m deep, with a frameless glass railing 1.05 m high |
| View | Harbour and hills, supplied live by the website. **Don't model or paint it** |

Use the approved drawings when they exist; they replace this table.

## 2. Style

Calm, warm and precise. Pale veined marble, taupe and warm grey, oak, soft wool
and linen, brushed bronze. Light from hidden strips and a few beautiful lamps.

- One metal finish throughout, matched to the façade sample.
- One marble. Veins continue across joints, and the island's sides fold down from
  its top.
- The reference pictures show mood. Don't copy a recognisable product or design.
- Rooms should look cared for and lived in, but not cluttered.

## 3. Files

| File | Contents |
|---|---|
| `shell.glb` | Hall, inner doors and frames, `Collision` shape |
| `living.glb`, `kitchen.glb`, `bedroom.glb`, `bathroom.glb`, `balcony.glb` | Everything seen inside that room, including the inner faces of its walls, floor and ceiling |
| `light/<room>_sky.png`, `_lamps`, `_morning`, `_afternoon` | Light bakes, section 7 |

All files share one origin, so they line up without moving anything. The origin
is the building's, as in the main specification. No file repeats another's
surfaces.

## 4. Names

```
Bedroom
├── Bedroom_Walls, Bedroom_Floor, Bedroom_Ceiling
├── Item_Bedroom_Bed                 one Empty per clickable thing
│   ├── Bed_Frame, Bed_Mattress, Bed_Cover, Bed_Pillow_1 …
├── Item_Bedroom_Wardrobe
│   └── Wardrobe_Door_Left …         separate if it should open
├── View_Bedroom_Main                camera position and direction, 1.6 m high
├── Hotspot_Bedroom_Bed              where its button floats
├── Lamp_Bedroom_Pendant_1           light positions
└── Door_Bedroom_Hall                centre of the doorway, on the floor
```

- Room names are exactly `Living`, `Kitchen`, `Bedroom`, `Bathroom`, `Balcony`.
- Moving parts have their origin at the hinge or rail.
- `Collision` is one simple closed shape per wall and large item: boxes, no
  detail, under 2,000 triangles in all. Doorways at least 0.9 m wide.

## 5. Rooms

Items in **bold** are clickable.

**Bedroom**
- **King bed** with channelled headboard, separate mattress, cover, throw, pillows
- **Bedside tables**, **pendant lamps**, bench, rug
- **Wardrobe** with opening doors
- Lowered ceiling with hidden light, marble and bronze wall behind the bed
- Full-height window, sheer and heavy **curtains**, artwork, plant

**Kitchen**
- **Island** in marble with seating, worktops, matching splashback
- **Cabinets** with even 3 mm gaps and real edges
- **Oven and microwave**, **refrigerator**, **hob**, extractor, dishwasher front
- **Sink and tap**, sockets, light under the wall cabinets
- A few well-chosen objects: fruit, flowers, a board

**Bathroom**
- **Freestanding bath** with floor-mounted tap; separate flat `Water` surface
- **Walk-in shower**: glass with hinges and seals, shower head, drain
- **Basin and vanity**, **mirror** (one flat plane named `Mirror`), **toilet**
- Stone walls with real joints, hidden lighting, towels, bottles without labels

**Living room**
- **Sofas**, armchair, pouf, **coffee table**, rug
- **Television**, about 75 inches, screen as a separate plane
- Dining table and chairs if the plan allows, **artwork**, shelves, books, plants
- **The bronze bay** as a window seat, designer lighting, timber floor

**Balcony**
- **Outdoor seating**, low table, planters with plants
- Glass railing, decking with drainage gaps, ceiling light, sliding door track

Artwork, books and screens must be original or licensed.

## 6. Detail

Visitors can stand 0.5 m from anything, so this needs finer modelling than the
façade.

- Bevel every edge that catches light, 1–3 mm on cabinets and stone.
- Fabric: modelled seams, piping, folds and slight sag. No sharp cushion corners.
- Nothing floats or sinks: furniture rests on the rug, and the rug on the floor.
- Model handles, hinges, taps, sockets, skirting and shadow gaps.
- Curtains with real thickness at the hem.

| File | Triangles | Suggested share |
|---|---|---|
| Living | 110,000 | Sofas 40k, plants 15k |
| Bedroom | 90,000 | Bed and fabric 45k, curtains 12k |
| Kitchen | 80,000 | Cabinets 25k, appliances 20k, stools 15k |
| Bathroom | 60,000 | Bath and fittings 35k |
| Balcony | 40,000 | Plants 20k |
| Shell | 20,000 | |
| **Total** | **400,000** | |

Use extra prefixes where needed: `MIR_` for mirrors, `WAT_` for water, `SCR_` for
screens.

**Textures.** About 1,000 px per metre on stone, timber and fabric seen up close;
500 px elsewhere. Share materials between rooms. At most 20 different materials
in the whole home. Marble needs a large source, at least 2.4 m across, so veins
don't repeat.

## 7. Light bakes

Four per room, on the second UV map (`Light`), from Cycles, without noise. Bake
**light only, with no surface colour**.

| Bake | Scene lighting |
|---|---|
| `sky` | Even white sky through the windows. No sun, no lamps |
| `lamps` | All lamps and strips. No sky, no sun |
| `morning` | Sun at 09:00, **bounced light only** |
| `afternoon` | Sun at 15:30, **bounced light only** |

- The sun's directions for both times will be supplied as a Blender file.
- Direct sun and its shadows are live on the website, so leave them out.
- 2048 px for the living room, 1024 px for the others, 16-bit.
- Tell us the exposure used for each bake.
- Curtains open, inner doors open, exactly as they stand in the model.

## 8. Order of work

1. Plain shapes for the whole home, to check proportion and walking routes.
2. **The bedroom, completely finished**, reviewed on the real website.
3. Kitchen, bathroom, living room, balcony.
4. Reference renders from every `View_` position, morning, afternoon and evening.

## 9. Accepted when

- Every item listed for the room is present, named and separate.
- Dimensions match the approved plan; furniture is real size.
- Triangles, materials and texture sizes are inside the limits.
- Light maps show no seams, splotches or leaks at corners.
- The website matches the reference renders at all three times of day.
- Close views at 0.5 m hold up for the bed, island, bath and sofa.
- Every third-party model, texture and artwork is listed in `LICENCES.md`.
- The client has approved it.
