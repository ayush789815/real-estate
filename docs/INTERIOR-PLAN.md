# Interior experience: architecture and integration plan

**Status: plan only. Nothing here has been built.** This is **Phase 4**. It
follows the interactive building explorer (Phase 3), which supplies the first
four steps of the visitor's journey. The brief for the 3D artist is in
[INTERIOR-SPEC.md](INTERIOR-SPEC.md).

## 1. What I checked first

| Checked | Result |
|---|---|
| Room height | 3.06 m clear, on every residential floor |
| Home size | 11 m × 15 m (floors 1–10), 12.1 m × 15 m (floors 11–12), walls included |
| Different layouts | **8**, counting mirrored pairs once, because the bronze bay moves from floor to floor |
| View from inside | Harbour, hills and sky, in real 3D. Works on floors 1, 6 and 12 |
| Frame rate from inside a home | 60 fps on an M2 Mac at 1440 × 860, high quality, with today's simple rooms |
| Today's rooms | Plain boxes meant to be glimpsed from outside. **Not usable** for a walkthrough |
| Today's light, indoors | Too dark. Exposure is set for outdoors, and there is no bounced light |

## 2. Your references against this building

The four pictures set the style: pale marble, taupe and warm grey, brushed brass,
hidden strip lighting, soft upholstery. They are used as **mood only**. Their
designs are not copied, and the pictures won't appear on the site, because their
rights are unknown.

| Reference | Fits? | What has to change |
|---|---|---|
| Bedroom | Yes | The lowered ceiling leaves about 2.85 m. The garden becomes the harbour. Needs a wardrobe |
| Kitchen | Yes | Needs a refrigerator that can be recognised as one |
| Bathroom | Yes | Needs a toilet. Its walls are travertine, while your list says marble: **please choose** |
| Living room | **No** | It is two storeys high, with a curved gallery and a garden with a pool. These homes are 3.06 m high and above a harbour |

For the living room I recommend its furniture, colours and evening mood in a
single-height room with the glazed corner and bronze bay this building already
has. A two-storey room would mean redesigning floors 11 and 12 as duplexes, which
changes the façade and the number of homes.

Two rules tie the rooms together and to the building: **one metal finish**,
brushed bronze matching the façade, and **one marble**, used in different ways.

## 3. The visitor's journey

| Step | Where | What happens |
|---|---|---|
| 1–3 | Phase 3 | Opens the building, picks a floor, picks a home |
| 4 | Phase 3 | The home's panel opens. The living room starts downloading quietly |
| 5 | Phase 4 | "Explore apartment" |
| 6 | Phase 4 | The camera flies to the home's own balcony and in through the open door |
| 7 | Phase 4 | Walks around, or jumps between rooms |
| 8 | Phase 4 | "Back to building" flies out the same way, to the same home |

If the room isn't ready, the camera waits on the balcony, looking at the view,
with progress shown. With reduced motion, flights become simple cuts.

**Which homes can be entered.** Start with one show home. I suggest **0603**: a
corner home, with a view from 24 m up. Other homes offer "See the show home" and
say plainly that their layout differs. Showing one interior behind all 34 doors
would mislead buyers.

## 4. Architecture

### Addresses and scene

| Address | Shows |
|---|---|
| `/homes` | Building explorer |
| `/homes/0603` | Explorer with that home's panel open |
| `/homes/0603/inside/bedroom` | Inside, standing in the bedroom |

Each room can be linked to, and the browser's Back button works. These addresses
share **one canvas**, so the flight inside is continuous. The hero keeps its own
scene and is not touched.

### Modules

```
client/src/
├── data/apartments/            rooms, viewpoints, hotspot text, which homes use which layout
├── store/interior.ts           current room, selected item, time of day, walking or flying
├── sections/interior/          room list, item panel, time switch, controls help
└── three/interior/
    ├── ApartmentModel.tsx      loads rooms, nearest first, and frees them on exit
    ├── WalkCamera.tsx          look, walk, touch, flights between rooms
    ├── collision.ts            keeps visitors out of walls and furniture
    ├── RoomLight.tsx           light maps, exposure and reflections for each room
    ├── Hotspots.tsx            positions from the model, buttons in HTML
    └── Entrance.tsx            the way in and out
```

| Existing part | Use |
|---|---|
| `SceneCanvas`, context recovery, quality governor | Unchanged |
| Sun, sky, water, surroundings | Unchanged. They *are* the view |
| Model roles, checks, sets, placeholder notice | Extended to apartments |
| `ShotCamera` | Unchanged, hero only |
| `three-mesh-bvh` | Already installed for the pipeline; also used for collision |

### Model files

```
client/public/models/production/apartments/corner-a/
├── shell.glb          hall, inner doors, invisible collision shape
├── living.glb         kitchen.glb   bedroom.glb   bathroom.glb   balcony.glb
└── manifest.json      sizes, rooms, doorways, viewpoints, approval status
```

Each room owns the inner faces of its walls, so rooms can be replaced one at a
time. Inside a file, furniture is named individually (`Item_Bedroom_Bed`), which
is what makes it clickable. Positions for viewpoints, hotspots and lamps are
Empties in the same file; their wording stays in `data/`, so text can be edited
without Blender.

## 5. Moving around

| Input | Action |
|---|---|
| Drag | Look around. The pointer stays free to click things |
| W A S D or arrow keys | Walk, at about 1.4 m per second |
| Click or tap the floor | Walk there |
| Click an item or hotspot | Move closer and open its details |
| Room list | Go to that room |
| Escape | Close details, then return to the building |

- **Collision:** a simple hidden shape, not the detailed furniture. Visitors slide
  along walls instead of sticking to them. Eye height is fixed at 1.6 m.
- **Between rooms:** the camera follows doorways and never passes through walls.
- **Clickable features:** item details; also curtains, lamps, the television and
  the balcony door if they are modelled as separate parts.
- **Accessibility:** rooms and hotspots are real buttons, every room has a written
  description, and everything works from the keyboard.

## 6. Light and materials

This decides whether it looks like a real apartment. Realistic indoor light is
mostly light that has bounced, which a browser can't calculate live.

| Light | How |
|---|---|
| Sky light through the windows | Baked in Blender, coloured live by the hour |
| Lamps, strips and spotlights | Baked separately, so they can be switched on |
| Direct sun and its shadows | **Live**, using the existing sun |
| Sunlight bounced off floors and walls | Baked for morning and for afternoon |

Because of that last row, visitors choose **Morning, Afternoon or Evening**
indoors rather than dragging a continuous clock. Every in-between hour would need
its own bake.

| Surface | How |
|---|---|
| Polished marble, lacquer, brass | Each room has its own captured reflections, corrected to its walls |
| Marble floors, high quality only | A true mirror image in the current room, if tests hold 60 fps |
| Bathroom mirror | True mirror, only while in that room |
| Shower glass, railings | The existing glass shader |
| Bath water | Still surface with gentle ripples. No flowing water |

Exposure changes smoothly between rooms and the balcony, as eyes do. No extra
post-processing is planned.

## 7. Performance

| Measure | Target |
|---|---|
| Triangles, whole home | 400,000 |
| Drawn at once | Current room and the ones visible through its doors |
| First room download | 4 MB or less *(estimate)* |
| Whole home | 15 MB or less on desktop, 8 MB on phones *(estimate)* |
| Graphics memory for textures, including outside | 350 MB desktop, 150 MB phone *(target)* |
| Frame rate | 60 fps desktop; phones to be measured |

- The other homes are not drawn while inside.
- Leaving frees everything except the building.
- **Compressed textures (KTX2) are likely to be needed here**, unlike outside:
  five rooms of marble, fabric and light maps exceed a phone's memory otherwise.
  The encoder isn't installed, and I'd ask before adding it.

## 8. What has to be supplied

I can build the navigation, loading, lighting system and checks. I can't produce
the luxury rooms themselves, and I won't present generated boxes as furniture.

| Needed | From |
|---|---|
| Approved floor plan of the show home | Architect |
| Interior design: finishes, furniture, lighting | Interior designer, or the visualisation artist |
| The room models and light bakes | Artist, using [INTERIOR-SPEC.md](INTERIOR-SPEC.md) |
| Furniture and appliances | Licensed models that allow public web use, or custom made |

Real branded furniture and appliances need the brand's permission.

While building, I'd use **grey test rooms** with no finishes, only to test
walking, doors and speed. Visitors won't be able to open them: "Explore apartment"
appears only once a real room set exists.

## 9. Steps

| Step | Work | Needs the artist? |
|---|---|---|
| 4.1 | Addresses, shared scene, grey test rooms | No |
| 4.2 | Walking, looking, touch, collision | No |
| 4.3 | Way in and out, room-to-room flights | No |
| 4.4 | Hotspots, item details, room list, accessibility | No |
| 4.5 | Apartment import and checks | No |
| 4.6 | Light maps, times of day, room reflections, mirrors | One finished room |
| 4.7 | **Review: one finished room on the real site** | Yes |
| 4.8 | Remaining rooms, balcony | Yes |
| 4.9 | Phones, speed, accessibility, full regression | Yes |

The bedroom is the best first room: it has marble, fabric, curtains, a big window
and hidden lighting, so it tests nearly everything.

## 10. Risks

| Risk | Response |
|---|---|
| No floor plan or interior design yet | Steps 4.1–4.5 can go ahead; room modelling can't |
| Phone memory | Nearest rooms only, smaller textures, KTX2. Test real phones at 4.7 |
| Furniture licences forbid web use | Checked before modelling, recorded in `LICENCES.md` |
| The show home mistaken for every home | Clear label on every other home |
| Building design changes | Room models depend on its window positions, so fix those first |

## 11. Decisions needed

1. **Living room:** single height in your reference's style (recommended), or
   redesign floors 11–12 as duplexes?
2. **Show home:** 0603, or another?
3. **Bathroom walls:** travertine as pictured, or marble as listed?
4. **Who supplies** the floor plan, interior design and room models?
