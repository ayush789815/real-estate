# Oriel

A 3D property site built on React, Three.js and React Three Fiber. "Oriel" and
its homes are fictional, and the building is a **generated placeholder model**.
See [docs/PLAN.md](docs/PLAN.md) for the design, scene architecture, asset list
and phases.

```
npm install
npm run dev       # http://localhost:5180
npm run build     # type-check and production build
npm test          # rules and calculations, a few seconds
npm run test:browser # the built site in Chrome, about eight minutes
npm run measure   # drawing speed and graphics memory, about four minutes
npm run assets    # regenerate the placeholder (about a minute)
npm run model     # import a real model from assets/source
npm run rooms     # import interior rooms from assets/source/apartments
npm run rooms:test # rebuild the grey test rooms from the floor plan
npm run plan      # redraw the show home floor plan from its measurements
```

| Address | Shows |
|---|---|
| `/` | The homepage: the hero, three homes by their light, and a drawing of every home so far |
| `/?sections=all` | Private: the outline of the whole homepage, with what isn't built yet |
| `/homes` | The building explorer |
| `/homes/floor-6` | Floor 6, opened |
| `/homes/0603` | Home 0603 in the building |
| `/homes/0603/details` | Its own page: view from the bay, sun hours, floor plan |
| `/homes/0603/inside` | Inside it, in the foyer. Also 0303 and 0903 |
| `/homes/0603/inside/kitchen` | In the kitchen. Every room on the plan has an address |
| `/homes/0603/tour` | The guided tour |
| `/homes/0603/tour/kitchen` | The tour, paused at the kitchen stop |

The four with `inside` or `tour` lead to "no page" until the rooms are real, except with
`?rooms=test` (grey test rooms) or `?rooms=draft` added.

The web host must serve `index.html` for addresses that aren't files. Availability
and room counts are sample data in `client/src/data/homes.ts`.

`test:browser` and `measure` use the Chrome installed on this computer, with an empty
profile that is deleted afterwards. Set `CHROME_PATH` if it isn't found. They build
and serve the site themselves, so no server has to be running. Phones and tablets are
**simulated**: screen, touch and layout are true to life, speed is this computer's.

Add `?quality=high`, `medium` or `low` to the address to pin a quality tier.
Without it, the site measures its own frame rate and adjusts. `npm run measure -- phone Hero`
measures only the devices and views named.

## Using a real architectural model

Give the artist [docs/MODEL-SPEC.md](docs/MODEL-SPEC.md) and
`docs/hero-cameras.glb`. Put their `tower.glb` and `site.glb` in `assets/source`:

```
npm run model                                  # check it and build a private draft
npm run model -- --check                       # check only
npm run model -- --publish                     # show it to visitors, marked "Draft model"
npm run model -- --publish --approved "Rev C"  # show it without a notice
```

See a draft by adding `?model=draft` to the address, and compare it with
`?model=placeholder`. The placeholder is never overwritten and is shown if a
real file can't be loaded. To go back to it, delete
`client/public/models/production` and `client/src/data/model-sets/production.json`.

Drafts are kept out of git, but a build made on this computer includes them.
Delete `client/public/models/draft` and `client/src/data/model-sets/draft.json`
before deploying from here.

`npm run model:proof` sends the placeholder through the importer as if it came
from Blender. `npm run model:cameras` rewrites the camera file after a change to
`client/src/data/heroShots.ts`, and `docs/interior-sun.glb`, the sun for the
artist's light bakes.

## Using real interior rooms

The home isn't open to visitors yet: no button leads inside. The artist's brief is
[docs/INTERIOR-SPEC.md](docs/INTERIOR-SPEC.md). Put one room file or several in
`assets/source/apartments/corner-bay`, for example `master.glb`:

```
npm run rooms -- --check                       # check only
npm run rooms                                  # build a private draft
npm run rooms -- --publish --approved "Rev B"  # make it the real room
```

Light maps go in a `light` folder beside them, as the brief describes.
Only the files delivered are replaced, and no code changes. See them at
`/homes/0603?rooms=draft`, then **Explore apartment**; missing rooms are filled
with grey test rooms. `/dev/rooms?rooms=draft`, with `npm run dev` only, shows how
each file loads. The button appears for everyone once all eleven files are real.

What visitors read about each clickable item is in
`client/src/data/apartments/details.ts`. Finishes there are **sample text** and are
shown as such, until the interior design is approved.

To undo a draft, delete `client/public/models/apartments/corner-bay/draft` and
`client/src/data/apartment-sets/corner-bay.draft.json`. Do this before deploying
from this computer, as for building drafts.
