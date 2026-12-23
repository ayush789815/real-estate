# Interior experience: implementation plan

**Status: milestones A to G approved. Still open: the finished rooms, and tests on real phones, iOS and Safari.** This is Phase 4. It continues the building explorer (Phase 3).

| Document | For |
|---|---|
| [SHOW-HOME-PLAN.md](SHOW-HOME-PLAN.md) | The floor plan, its assumptions and problems found |
| [INTERIOR-SPEC.md](INTERIOR-SPEC.md) | The brief for the 3D artist |
| This file | How it will be built |

## 1. What I reviewed

| Reviewed | What it means for the interior |
|---|---|
| Addresses (`/homes/0603`) | Extended, not changed. The address stays the only record of where the visitor is |
| Explorer scene | Interior joins the same canvas, so nothing reloads on the way in or out |
| `ExplorerCamera` (orbit) | Unchanged. It hands over to a separate interior camera and gets it back |
| Sun, sky, water, site | Unchanged. They are the view from the windows |
| Shadows | Cover the whole building today, too coarse for a room. Inside, the same shadow map is aimed at the home, giving about 13 mm per pixel |
| Camera near limit | 0.5 m today, which would cut through furniture. 0.1 m inside |
| Exposure and reflections | Set for outdoors. Inside needs its own exposure and reflections for each room |
| Model import (`npm run model`) | Handles the building and site. Needs a third kind: apartments |
| Download screen | Waits for all files at once. Rooms need their own quiet progress |
| Home numbers | `Unit_0603` links model, data and address. Kept |

## 2. Decisions your brief settles

| Earlier question | Now |
|---|---|
| Living room height | Single storey, as in your new pictures |
| Bathroom walls | Travertine in both bathrooms; marble in the kitchen |
| Metal | Brushed brass inside. Window frames stay dark bronze, like the façade |
| Moving the view | Mouse look, with drag and touch as alternatives |
| Times of day | Two indoors: **Daylight** and **Evening** |

Indoors, realism comes from light that has bounced around the room. A browser
can't calculate that live, so it is prepared in Blender for set times. That is
why the all-day slider stops at the front door.

## 3. The visitor's journey

1. Building, floor, home and information panel: as today.
2. **Explore apartment** and **Guided tour** appear in the panel of homes 0303,
   0603 and 0903.
3. The camera flies towards the home while the first rooms download, then
   dissolves to the open front door. With reduced motion it simply cuts.
4. Inside, the visitor can switch between the tour and walking at any time
   without losing their place: **Explore from here**, or **Guided tour**, which
   goes on from the nearest stop.
5. **Back to building** returns to the same home in the explorer.

| Address | Shows |
|---|---|
| `/homes/0603` | Explorer, as today |
| `/homes/0603/inside` | The foyer |
| `/homes/0603/inside/kitchen` | Standing in the kitchen |
| `/homes/0603/tour` | The tour, at the first stop |
| `/homes/0603/tour/kitchen` | The tour, paused at the kitchen stop |

The other 31 homes have different shapes. Their panel says so and links to the
show home, once visitors can enter it. Showing this interior as theirs would mislead buyers.

**Until real rooms exist**, the button stays hidden from visitors. The test rooms
open with a private address, as draft buildings do now, under a permanent
"Test rooms" notice.

## 4. Modules

```
client/src/
├── data/apartments/
│   ├── plan.ts, cornerBay.ts     floor plan (A)
│   ├── roomFiles.ts, roomSets.ts which rooms are in which file, who sees what (B)
│   ├── solids.ts                 walls, glass and furniture nobody walks through (D)
│   ├── sight.ts                  what can be seen from where, through doors and windows (G)
│   ├── inside.ts                 which homes have a plan, room addresses (C)
│   ├── tour.ts                   stops, viewpoints, wording (E)
│   └── details.ts                wording for every clickable item (F)
├── store/interior.ts             what the view shows, covered or not, time of day (C)
├── store/visitor.ts              where the visitor stands, and the touch stick (D)
├── store/tour.ts                 playing, on the way, waiting or finished (E)
├── store/details.ts              which item is open or pointed at (F)
├── sections/interior/
│   ├── useJourney.ts             in, out and from room to room (C)
│   ├── Cover.tsx                 hides the change; progress and failures (C)
│   ├── InsideControls.tsx        room name, room list, time of day, way out (C)
│   ├── FloorPlan.tsx             the small plan (C), with the visitor on it (D)
│   ├── MoveStick.tsx, HeldHint.tsx  touch stick; dot and help for mouse look (D)
│   ├── TourControls.tsx          the tour's words and buttons (E)
│   ├── ItemPanel.tsx             what an open item says; focus in and back (F)
│   └── controls.tsx              what the two sets of controls share (E), item list (F)
├── three/cameras/
│   ├── InteriorCamera.tsx        stands, looks around (C) and walks (D)
│   ├── TourCamera.tsx            rides from stop to stop, pauses, rejoins (E)
│   ├── lens.ts, useDrag.ts, stand.ts  what the two cameras share (E)
│   └── regard.ts                 turns the view to an open item (F)
└── three/interior/
    ├── HomeRooms.tsx             rooms and camera in their place in the building (C)
    ├── OpenedHome.tsx            hides the building's own version of the home (C)
    ├── roomMaterials.ts          simple indoor light, for rooms without light maps (C)
    ├── roomLight.ts              light maps and reflections in the materials (F)
    ├── RoomProbes.tsx            captures each room's reflections (F)
    ├── RoomMirror.tsx            the master bathroom's true mirror (F)
    ├── rooms/RoomLibrary.ts      which rooms to load, retry and free (B)
    ├── rooms/Rooms.tsx           puts them in the scene (B)
    ├── rooms/loadRoom.ts         a room file and its light, side by side (F)
    ├── rooms/readRoom.ts         finds items, views and doors by name (B)
    ├── Sightlines.tsx            leaves out what can't be seen (G)
    ├── walk/keys.ts              keys held down → wanted movement (D)
    ├── walk/collision.ts         wanted movement → allowed movement (D)
    ├── walk/route.ts             a way round walls and furniture to a spot (D)
    ├── walk/outline.ts           cuts a model at body height into an outline (D)
    ├── walk/groundOf.ts          outline of a whole home: rooms and façade (D)
    ├── walk/pointAt.ts           what someone clicked or tapped (D)
    ├── tour/leg.ts               one smooth way between two stops (E)
    ├── hotspots/Hotspot.tsx      one reusable marker (F)
    ├── hotspots/Hotspots.tsx     raycasting and selection (F)
    ├── hotspots/SpotField.ts     what is near, in sight and under the pointer (F)
    └── hotspots/readSpots.ts     items from the model, or from the plan (F)

client/pipeline/rooms/
├── lightMaps.ts                  three baked pictures → one small file (F)
├── unwrap.ts, bakeTestLight.ts   real light maps for the grey test rooms (F)
└── …                             checks and import (B)
```

Three things depart from the first plan. The rooms join the explorer's own scene
instead of getting one of their own, so the building, harbour and light are never
loaded twice. And the address changes first, with the view following once it is
covered, so the browser's Back button works at any moment, even halfway in. The tour's
paths are worked out from the walking route instead of being drawn by hand in
GSAP, so they fit any furniture and can be joined from any spot.

One rule keeps models replaceable: **code never refers to a mesh**. It asks for
rooms, items, viewpoints and doorways by name, and gets them from the model's
named nodes, or from the floor plan when the model doesn't supply them.

| Data | Source |
|---|---|
| Walls, furniture limits, doorways | The model's `Collision` shape; the floor plan until then |
| Viewpoints, hotspots, lamps | Named empties in the model; the floor plan until then |
| All wording | `data/`, so it can be edited without Blender |

## 5. Explore freely

| Input | Action |
|---|---|
| W A S D or arrows | Walk at 1.4 m per second |
| Shift | Walk faster, 2.2 m per second |
| Q and E, or the arrow buttons | Turn |
| Drag | Look around |
| Click or tap the floor | Walk there, round anything in the way. A ring marks the spot |
| "Mouse look" button | The mouse looks around without dragging, with a small dot in the centre. Other controls step aside |
| Escape | Frees the mouse again. The controls return: Mouse look, Rooms, Back to the building |
| Touch | A stick walks with one thumb, the other looks, tap the floor to walk there |
| Click or tap an item | Opens it (F) |
| Room list | Go to any room, always available, works from the keyboard |

- **Collision.** The visitor is a 0.25 m circle tested against wall and furniture
  outlines. They slide along surfaces instead of sticking. Movement is split into
  small steps, so a slow frame can't carry anyone through a wall.
- **Limits** come from the model's `Collision` and doors, cut at shin, waist and
  shoulder height, plus the bronze frames and screens of the building itself,
  which differ per home. Only rooms and doorways count as floor, so even a gap in
  a model's `Collision` can't let anyone out.
- **The address follows** the visitor from room to room without adding to the
  browser's history, so Back always leads out of the home.
- With reduced motion, a click or tap moves straight to the spot.
- No physics library is needed: the home is on one level.
- Inner doors stand open. The front door is closed and solid.
- Dragging is the normal way to look and holding the mouse is a choice. The first
  plan had it the other way round, but then visitors would lose their pointer,
  and the buttons with it, the moment they arrived.
- Eye height 1.6 m, no head bob. Speed eases in and out over 0.15 s.

## 6. Guided tour

| # | Stop | Looks at |
|---|---|---|
| 1 | Entrance foyer | Down the foyer to the water |
| 2 | Living room | Sofa, television wall and bay |
| 3 | Dining area | Table, with the balcony behind |
| 4 | Kitchen | Island and marble splashback |
| 5 | Master bedroom | Bed and glazed corner |
| 6 | Master bathroom | Bath under the window |
| 7 | Bedroom 2 | Bed, desk and windows |
| 8 | Bedroom 3 | Bed and wardrobe |
| 9 | Balcony | The harbour, from the living balcony |

- Paths are smooth curves through doorways, checked by the same collision test as
  walking, so the camera can't cut through a wall.
- Limits for comfort: at most 1 m per second and 35° of turn per second, slow
  start and stop, no roll.
- Paths are worked out when they are needed, from where the camera is. New
  furniture needs no new paths.
- The long way back from bedroom 3 to the balcony passes rooms already seen, so it
  uses a short dissolve.
- At each stop: a slow drift, the room's name and two sentences, then it moves on.
- Controls: previous, next, pause, stop list, exit, **Explore from here**.
- Next while travelling arrives at once. Previous while travelling returns to the
  stop just left. Previous at a stop, and the stop list, cut.
- If the next room is still loading, the camera slows down and waits outside it.
- The viewpoints are ours and provisional. A `View_<Room>_Tour` in a room file
  replaces them.
- Touching the view pauses the tour. With reduced motion, stops cut instead of
  travelling and wait for Next.

## 7. Hotspots

- Real three.js raycasting against one simple box per item, not its triangles.
- A marker shows only when the item is within 4 m and nothing is in front of it.
- Selecting moves the view slightly closer and opens the item's panel. Focus goes
  to the panel and returns afterwards.
- Every item is also in a plain list, under **Details**, for keyboards and screen
  readers. Choosing one there walks to it first.
- On the tour, markers show at the stops only. Opening an item pauses the tour, and
  playing on closes it.
- Text says only what is known. Until the interior design is approved, materials
  and appliances are marked as sample text.

## 8. Light and materials

| Light | How |
|---|---|
| Sky light, bounced sun, lamps | Three light maps per room file, mixed for Daylight or Evening |
| Direct sun and its shadows | Live, with the existing sun fixed at the chosen hour |
| Reflections on marble, brass, glass | Captured once per room, corrected to its walls |
| Master bathroom mirror | A true mirror image, only while in that room |
| Marble floor or worktop mirror images | Not built. They need finished marble to judge |

The import packs a room's three light maps into one file of 6 to 26 kB for the
test rooms: how bright each light is, plus one average colour each. Coloured light
from single objects, such as a red chair on a white wall, is not kept. The lamps
stay at half strength by day, or rooms without windows would be black. Without a
light map, or if it can't be loaded, a room gets the simple light it had before.

The light itself was tuned on grey boxes. **It has to be judged again on the first
finished room.**

Outside keeps its existing materials. Bloom stays as subtle as it is today, and
no new post-processing is planned.

## 9. Loading and speed

| Measure | Target |
|---|---|
| Added to the site before someone enters | Nothing but a small piece of code |
| Triangles, whole home / seen at once | 600,000 / 300,000 |
| Draw calls indoors, including the view | Under 250 |
| Download before entering: foyer, living, kitchen | 8 MB desktop, 4 MB phone *(estimate)* |
| Whole home | 25 MB desktop, 12 MB phone *(estimate)* |
| Graphics memory for textures, including outside | 400 MB desktop, 180 MB phone |
| Frame rate | 60 fps on the reference Mac; at least 30 fps on supported phones |

- Nearest rooms load first. Phones keep rooms up to one door away, tablets two,
  computers all of them.
- Rooms that no doorway or window shows aren't drawn, nor are the other homes. In a
  room without a view, neither are the harbour, the building and the sky. What is left
  out still throws its shadow and is still there in reflections.
- `three/core/device.ts` judges the device once, from its graphics chip, memory,
  processor and screen, and sets how much graphics memory to use. `qualityGovernor.ts`
  then follows the measured frame rate, and carries its level from page to page.
- Light maps and stone textures probably need **KTX2 compression** to fit phones.
  That requires an encoder that isn't installed. I'll ask before adding it.
- If a room fails to load, the visitor can retry it or carry on elsewhere. The
  tour says what is missing and offers to try again or skip to the next stop.

## 10. What I can't make

I can build everything in sections 3–9. The finished rooms need people:

| Needed | From | Blocks |
|---|---|---|
| Approval of the floor plan | Architect, or you for now | Detailed modelling |
| Interior design: exact finishes, furniture, lamps | Interior designer, or the artist | Detailed modelling |
| All fabric: sofas, beds, bedding, curtains, rugs | **Professional Blender artist** | Every room |
| Kitchen, cabinets, appliances, taps | **Artist** | Kitchen, bathrooms |
| Baths, basins, toilets, shower fittings | **Artist** | Bathrooms |
| Lamps, plants, artwork, accessories | **Artist**, or licensed models | Every room |
| Light maps for all rooms | **Artist**, in Cycles | Realism everywhere |
| Scanned marble, travertine, oak, plaster, fabric | Licensed library | Every room |

Blender is not installed on this computer, and I won't present generated shapes
as luxury furniture. Until real rooms arrive, I'll use **plain grey test rooms**
built from the floor plan at true size. They prove walking, the tour, hotspots
and speed. They can't show how the finished home will look.

## 11. Milestones

Each ends with a production build, tests, checks on screen, a console check and a
report. **I stop after each one for your approval.**

| | Work | Finished when | Needs the artist |
|---|---|---|---|
| **A** | Floor plan, artist's brief, this plan | You approve them | No |
| **B** | Import and checks for room files; loading, retry and freeing rooms; grey test rooms | A room file can be replaced without touching code; leaving frees its memory | No |
| **C** | Interior scene, way in and out, addresses, room list; explorer shows the approved plan | In and out 10 times with no memory growth; explorer behaves as before | No |
| **D** | Walking, mouse, touch, collision | Automated walks of 100,000 random steps never leave the rooms | No |
| **E** | Guided tour | Every path clears walls and furniture; all controls work | No |
| **F** | Hotspots, item panels, light for day and evening | Every listed item opens by mouse, touch and keyboard | Wording and light need one finished room |
| **G** | Speed, phones, accessibility, full regression | Targets in section 9 measured on real devices | All rooms, for the final result |

The artist can work in parallel from the moment A is approved. The first finished
room, the master bedroom, should be reviewed on the site before the others are
modelled.

**D, measured.** 100,000 random steps in the plan and in each of the three homes:
nobody left the rooms or came closer than 0.25 m to anything, and there is a way
from every room to every other. `client/tests/walk.test.ts` repeats this in four
seconds. On screen, a walk through all twelve rooms and both balconies held 60
frames per second on a desktop.

**E, measured.** The tour lasts 2.8 minutes. Every path is clear of walls and
furniture in the plan and in each of the three homes, at no more than 1 m and 35°
per second, and can be joined from any room. `client/tests/tour.test.ts` repeats
this. On screen it played from the third stop to the last at 60 frames per second
on a desktop. Ten visits left graphics memory unchanged. Not yet tried on a real
phone; that is part of G.

**F, measured.** All 37 items open from the list by keyboard, by mouse and by touch,
with focus going to the panel; closed from the list, focus goes back to it. Input was
simulated in a desktop browser. On the grey test rooms the living room, kitchen,
master bedroom and master bathroom (with its mirror) hold 60 frames per second on a
desktop, by day or evening. Ten visits left graphics memory unchanged. A light map
that is missing or damaged leaves its room with simple light. The pipeline is covered
by `client/tests/roomLight.test.ts`, the items by `client/tests/details.test.ts`.
Not done: final wording and light, which need a finished room; wardrobe doors that
open; a real phone and real mouse look.

**G, measured** with `npm run measure` on a MacBook with an Apple M2, 23 December 2026,
grey test rooms, before (milestone F) and after. The phone and tablet are simulated:
their screen size, sharpness and memory settings are real, their speed is the M2's.

| | Desktop, F → G | Phone 390 × 844, F → G |
|---|---|---|
| Graphics memory, living room | 753 → 520 MB | 411 → 117 MB |
| Triangles per frame, living room | 1.11 M → 0.60 M | 1.11 M → 0.46 M |
| Triangles per frame, hall | 1.12 M → 0.01 M | 1.12 M → 0.01 M |
| Draw calls, living room / kitchen | 108 / 155 → 105 / 35 | 94 / 119 → 89 / 29 |
| Drawing one frame flat out, living room | 9.2 → 8.9 ms | 1.8 → 1.8 ms |
| Drawing one frame flat out, kitchen | 10.3 → 5.7 ms | 2.1 → 1.3 ms |
| Frame rate, every view | 60 → 60 | 60 → 60 |

| Target from section 9 | Result |
|---|---|
| Under 250 draw calls indoors | Met: 105 at most in the views measured |
| 180 MB on phones | Met: 117 MB, simulated |
| 400 MB on desktop | **Missed: about 500 MB.** 160 MB of it smooths edges at 1.6× sharpness |
| 60 fps on the reference Mac | Met |
| 30 fps on supported phones | **Not measured.** Needs real phones |
| Downloads | Met with test rooms, which are tiny. To be measured again with real ones |

Leaving rooms out helps most where it will matter most: finished rooms will hold up to
600,000 triangles, against 15,000 in the test rooms. Ten visits, three rounds of all
rooms and four changes of page left graphics memory unchanged.

**G, accessibility.** Every screen is checked for names, headings, contrast against the
picture behind the text, target sizes, the Tab key, visible focus, 200% zoom and reduced
motion. Known gaps: no screen reader has been tried by hand, and the walking keys
W A S D can't be switched off (the arrow keys and the Rooms list do the same).

**G, not done.** Real phones and tablets, anything on iOS, and mouse look in Safari,
which needs *Allow remote automation* switched on in Safari's own settings. KTX2
compression, which needs an encoder that isn't installed.

## 12. Risks

| Risk | Response |
|---|---|
| No artist or interior design yet | B–E go ahead; the luxury result waits |
| Phones run out of memory | Fewer rooms at once, smaller textures, KTX2; real phones tested early |
| Mouse look makes some people unwell | Drag alternative, guided tour, room list, no head bob |
| The building's design changes | Plan and windows are data; room models would need rework, so fix the façade first |
| Furniture licences forbid web use | Checked before modelling, recorded in `LICENCES.md` |

## 13. Decisions needed

1. ~~Approve floor plan P1.~~ Accepted on 20 December 2026.
2. **Show home for three identical homes only** (recommended), with a clearly
   labelled link from the others?
3. **Who will design and model the rooms?**
