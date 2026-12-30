# Phase 5 plan: the rest of the site

**Status: plan approved on 25 December 2026. Milestones A and B are approved and on
`main`. C is built and waiting for approval. D and E haven't been started.**

## Milestone C, as built

- **The building** (`sections/building/TheBuilding.tsx`, `data/buildingTour.ts`). The
  storeys come apart and close again with the scroll, then the camera goes to the bays,
  the glass corner and the two floors that step back. What it says follows from the
  building's dimensions, and is tested against them.
- The storeys come from the explorer's model (`three/models/Storeys.tsx`), fetched a screen
  and a half before it is needed. If it can't be loaded the building stays whole.
- **Shared places**: the lobby, the quay, the steps and the deck at dusk. The camera rests.
- **About** (`data/about.ts`): sample text, marked as such. Developer, architect, address
  and completion read "Not announced yet" until there are facts.
- **Inside** is built and hidden until every room is real. `/?rooms=test#inside` shows it.
- The menu now has Homes, Building and About, and folds behind a button on phones.

| Measured on 30 December 2026, M2 | Desktop | Simulated phone |
|---|---|---|
| Hero | 479.5 MB, 60 fps | 109.1 MB, 60 fps |
| The building apart | 495.1 MB, 60 fps | 124.8 MB, 60 fps |
| Extra download on getting near | 1.6 MB | 1.6 MB |

**Missed on phones:** graphics memory grows by 14%, 5 MB more than the 10% set in
section 4. It is well under the 180 MB the rooms were given. To be looked at in E.

**Not done.** Real phones.

## Milestone B, as built

- **Homes by their light** (`sections/homes/ByLight.tsx`, `data/featured.ts`). After the
  hero the day runs back to morning while the camera crosses the harbour, then it goes to
  0603, 1002 and 1101, each at its hour and with a frame round it. The view travels from
  the hero without a cut.
- **Every home** (`EveryHome.tsx`). The south front as a drawing with 34 homes and 12
  floors to open. It can show which homes have morning or evening sun.
- **A page for each home**, `/homes/0603/details` (`pages/HomePage.tsx`): the live view
  from its bay, facts, sun hours for three days of the year, the floor plan where there is
  one, and available homes with the same light. The explorer links to it.
- Sun hours (`data/sunHours.ts`) are tested against the sun that lights the 3D view.

| Measured on 26 December 2026, M2 | Desktop | Simulated phone |
|---|---|---|
| Hero, a home by its light | 479.5 MB, 60 fps | 109.1 MB, 60 fps |
| From the bay of a home | 450.6 MB, 60 fps | 103.2 MB, 60 fps |

With motion off the hero is still identical, pixel for pixel, to the one before phase 5.

**A fault from milestone G, fixed here.** When the quality level changed after sunset, or
a page opened on a night view, the building vanished until daylight: its new shadow map
was never drawn. The published `phase-4-interior` branch still has this fault.

**Different from the plan.** The link to enquire about a home comes with the form, in E.
The explorer is linked from the drawing, the featured homes link to their own pages.

**Not done.** Real phones. The mouse tests for items indoors failed now and then while
other tests ran beside them, on a different item each time; by themselves all 13 pass.

## Milestone A, as built

- The 3D view stands still behind the page (`sections/stage/Stage.tsx`). A section that
  shows it calls `useTurn`; `store/stage.ts` decides whose turn it is, and
  `three/scenes/StageScene.tsx` holds each section's camera and hour.
- Nothing is drawn while the view is covered.
- `data/sections.ts` lists the page from top to bottom. A section and its menu entry
  appear to visitors once it is marked `built`. **Until then the menu still shows only
  Homes.** `/?sections=all` is a private address that shows the outline of the whole
  page and the full menu.
- The menu folds behind a button where it doesn't fit in a row.
- The footer has the number of available homes, the links, and what isn't real.

| Hero, compared with before | |
|---|---|
| Pictures with motion off: desktop, phone upright and sideways, five hours each | Identical to the last pixel |
| Graphics memory | 479.5 MB desktop, 109.1 MB simulated phone: both unchanged |
| Speed | 60 frames a second, unchanged. Flat out, up to 8% more time per frame; two runs of the new version differ by as much |
| Download | 4.34 MB, was 4.33 |

Not done: real phones, where the browser's bars change the height of the window. The
view is made as tall as the window gets, but simulated Chrome can't show that.

## Summary

- Before this phase the homepage was only the hero, and the menu had one link, **Homes**.
- Phase 5 adds the rest of the homepage, a page for each home, and an enquiry form.
- The building stays in 3D down the page. It is the same live model, not pictures of it.
- It is built in five milestones, A to E, each approved before the next.
- **The enquiry form can't send anything until there is a server, which is Phase 6.** It
  will say so, and never claim that a message was sent.
- The words need facts only you have. Until they arrive, sample text is marked as sample.

## 1. The idea

The hero ends after sunset with the lamps on. The rest of the page answers the question
the hero raises: **which home has the light you want?** So homes are introduced by the
hour they are at their best, not by price or size, and each home's page shows the sun
moving through it.

The look stays as it is: Ysabeau, the five colours, left-aligned text, wide margins.
There is one new device, a day drawn as a line from sunrise to sunset, the same as the
hero's clock. It is used only where it says something about light.

## 2. The homepage, from top to bottom

| | Section | What the visitor sees | 3D |
|---|---|---|---|
| 1 | Hero | As now | As now |
| 2 | Homes by their light | Three available homes, for morning, midday and evening. The camera goes to each one at its hour | Yes |
| 3 | Every home | The drawing of the south front, as in the explorer. Each floor and home is a link into it | No |
| 4 | The building | The storeys separate as you scroll, then the camera stops at the bay, the glazed corner and the stepped top | Yes |
| 5 | Inside | The way into the show home. **Hidden from visitors until the real rooms are published** | No |
| 6 | Shared places | What the building has for everyone who lives there | A still camera |
| 7 | The neighbourhood | The surroundings from above. Choosing a place moves the camera to it and draws the walk | Yes |
| 8 | About | Who is building it, and when | No |
| 9 | Enquire | The form | No |

Section 2 would open with these homes. All three are available in the sample data:

| Home | Its hour | Why |
|---|---|---|
| 0603 | Morning | East corner, and the show home |
| 1002 | Midday | Centre, facing south over the harbour |
| 1101 | Evening | West side, with the roof terrace |

Sections 3 and 5 link to the explorer and the show home instead of repeating them.

## 3. A page for each home

The explorer's address, `/homes/0603`, stays exactly as it is. The full page is
`/homes/0603/details`, linked from the explorer and the homepage:

- **The view from its bay**, live, at that home's real height, with the time of day to move.
- **Its sun**: the hours when direct light reaches each side, worked out from the sun's
  path and the way the home faces. It ignores shade from other buildings, and says so.
- Size, rooms, balcony, terrace and availability.
- **A floor plan for 0303, 0603 and 0903 only**, marked as a suggested layout. The other
  31 homes have no plan, and none will be invented.
- Other available homes with similar light.
- **Enquire about this home**, which opens the form with the home filled in.

## 4. How the 3D works

**One canvas for the whole homepage.** A second canvas would load the building again and
double the graphics memory, which phones can't spare. The hero's canvas moves behind the
page, and each 3D section takes its turn with it. Sections without 3D cover it, and
drawing stops while they do.

This changes how the hero is mounted, so it is done first, by itself, and compared with
today's hero picture by picture.

| | Rule |
|---|---|
| Hero | Downloads nothing more than it does today |
| Separating storeys | Uses the explorer's file (1.6 MB), fetched as the visitor gets near |
| Neighbourhood | A new file, 1 MB at most, fetched as the visitor gets near |
| Speed | 60 frames a second on the M2 |
| Graphics memory | No more than 10% above today's hero. Measured before milestone A starts |
| Reduced motion | The camera cuts between views instead of flying |
| No 3D available | Every section still makes sense as text and links |

**The neighbourhood is a placeholder**, like the tower: real 3D geometry generated by
code, labelled on screen. The building is fictional, so its streets and places are too.
Walking times are measured along the paths in the model. A real address would replace
this with survey or map data.

## 5. The enquiry form

- Asks for name, email, an optional phone number, the home and a message.
- Checks answers as you go, and says in words what to correct.
- Works by keyboard and screen reader. Nothing typed is put in the address, saved in the
  browser or sent to another company.
- Until Phase 6, visitors read that enquiries aren't open yet and the send button is off.
  In development it answers with success, failure and slow replies so that each can be tested.

## 6. What stays honest

- Sample facts live in `client/src/data/`, are marked as samples on screen, and can be
  replaced without touching the design.
- No invented prices, completion dates, awards, architects, partners or testimonials.
- **Shared places** describes only what the model has: the lobby, the quay with its
  planting and benches, the steps into the water and the bathing deck. No pool, gym or
  parking unless you say there is one.
- The grey test rooms are never used as pictures of the interior.
- The placeholder notice stays on every 3D view.

## 7. Milestones

| | Builds | Done when |
|---|---|---|
| **A. Foundation** | One canvas for the page, the fuller menu (also on phones), the footer | The hero looks and performs as it does today, and every existing test passes |
| **B. Homes** | Sections 2 and 3, and the page for each home | All 34 pages open from a link, and sun hours are tested against the sun's path |
| **C. Building** | Sections 4, 5, 6 and 8 | Storeys separate smoothly on desktop and simulated phone |
| **D. Neighbourhood** | Section 7 and its model | Every place can be reached by mouse, touch and keyboard |
| **E. Enquiry and full check** | Section 9, then speed, memory, phones, accessibility and regression for the whole site | All tests pass, and measurements are reported |

Each ends with a build, all tests, desktop and phone checks, and a report of what is done
and what isn't. Phones are simulated unless a real one is used.

## 8. Risks

| Risk | Response |
|---|---|
| Moving the canvas harms the hero | Done first and alone, with before and after pictures |
| The page becomes too long or busy | Three moving sections after the hero, with still ones between them |
| Sample text is mistaken for fact | Marked on screen, and listed in the report for you to replace |
| The production tower has other dimensions | Views come from the building's data, as in the explorer |
| Show home rooms still aren't ready | Section 5 stays hidden, and nothing else depends on it |

## 9. Decisions needed

None of these holds up milestone A.

1. **Is the building staying fictional?** Recommended for now. A real address changes the
   neighbourhood, so it is needed before D.
2. **The facts for About and Shared places**: who is developing it, when it completes and
   what residents share. Needed before C, or the sample text stays.
3. **Where enquiries should go**, and the privacy wording. Needed for Phase 6.
4. **The three featured homes**: 0603, 1002 and 1101 are suggested.
