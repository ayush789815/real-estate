# Show home: floor plan

**Status: plan P1, accepted by the client on 20 December 2026 for building the
walkthrough.** Since then one door moved, in revision P1.1 (see below). The plan
was drawn to fit the placeholder building. It is not an
architect's drawing and must not be used for sales or construction.

![Floor plan](show-home-plan.png)

The measurements live in
[cornerBay.ts](../client/src/data/apartments/cornerBay.ts). `npm run plan`
redraws the picture from them, and the tests check them.

## Which homes

**0303, 0603 and 0903.** These three have exactly the same windows, bay, corner
and entrance, so one interior is true for all of them. Only the view's height
changes, and that is live. The other 31 homes have different shapes.

## Rooms

| Room | Size (m) | Area | Daylight |
|---|---|---|---|
| Entrance foyer, with cupboards | 2.16 × 7.27 | 18.5 m² | From the living room |
| Bedroom hall | 1.20 wide | 8.6 m² | None |
| Living room, with the bay | 4.54 × 4.18, bay 3.08 × 2.65 | 27.1 m² | South |
| Dining area | 2.48 × 4.18 | 10.4 m² | South |
| Kitchen | 6.42 × 3.33 | 22.2 m² | From the living room |
| Master bedroom | 3.59 × 5.56 | 20.0 m² | South and east, glazed corner |
| Dressing room | 4.19 × 2.03 | 8.5 m² | From the bedroom |
| Master bathroom | 2.97 × 3.00 | 8.9 m² | East |
| Bedroom 2 | 4.19 × 3.83 | 16.0 m² | North, two windows |
| Bedroom 3 | 3.42 × 3.83 | 13.1 m² | North, two windows |
| Common bathroom | 2.32 × 1.88 | 4.4 m² | None, needs ventilation |
| Utility room | 1.70 × 1.88 | 3.2 m² | None, needs ventilation |
| **Inside** | | **160.8 m²** | |
| Living balcony | 3.73 × 1.55 | 5.8 m² | |
| Bedroom balcony, round the corner | | 12.7 m² | |

The website says 174 m², which includes the walls. Agree with the architect
which figure may be advertised.

## Why it is arranged this way

- **The water is visible from the front door**, straight down the foyer.
- Living, dining and kitchen are one space of about 60 m² along the harbour side.
- The master suite is a private sequence: hall, dressing room, bedroom, with the
  bathroom off the dressing room and the glazed corner at the end.
- The bath stands under the east window.
- Bedrooms 2 and 3 are at the quiet rear, beside their bathroom.
- All plumbing sits in the middle of the plan, close together.

Your reference plan gave the idea of an open living space beside a balcony, a
master bedroom with its own balcony, and a separate utility room. Its outline
doesn't fit this building, so it was not traced.

## What was checked

| Check | Result |
|---|---|
| Rooms and walls fill the home once, without gaps or overlaps | Yes |
| Windows, bay and entrance match the building | Yes |
| Every door is at least 0.9 m wide | Yes |
| Narrowest point on the way to any room | 0.8 m, to the living balcony; 0.9 m elsewhere |
| Furniture is inside its room and clear of everything else | Yes |

Not checked: building regulations, fire escape, structure, wheelchair access,
drainage and ventilation routes. Those need an architect.

## Assumptions

| # | Assumption |
|---|---|
| 1 | The outside of the building stays as the placeholder has it |
| 2 | No columns inside the home; the party walls and façade carry the floors |
| 3 | Inner walls are 0.12 m thick. The wall between television and bed may need more, for sound |
| 4 | Clear height 3.06 m. Lowered ceilings 2.7 m in the foyer, hall and bathrooms, 2.85 m around the edges of other rooms |
| 5 | Pipes can run vertically between the bathrooms, utility room and kitchen |
| 6 | Balcony floors are level with the rooms |
| 7 | Furniture sizes are typical, not specific products |

## Problems found in the placeholder building

1. **Ten homes have no way in.** The west-side homes on floors 1–10 don't touch
   the lift and stair core. The real design needs a corridor, or a second core.
2. **One north window is half blocked** by the core in these three homes. The plan
   uses the clear half and treats the rest as wall, so the façade should change
   to match.
3. ~~The website lists a 13 m² balcony for these homes.~~ Corrected in milestone C.
   Corner homes now include the strip around the corner.
4. ~~The explorer shows other rooms.~~ Since milestone C it draws this plan in the
   three homes.

None of these stops the interior work.

## Changes since P1

| Revision | Change | Reason |
|---|---|---|
| P1.1 | The bedroom's balcony door moved 0.45 m west, away from the corner. Same width | A fixed window frame of the building stood in the old opening |
