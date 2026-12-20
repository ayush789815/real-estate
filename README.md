# Oriel

A 3D property site built on React, Three.js and React Three Fiber. "Oriel" and
its homes are fictional, and the building is a **generated placeholder model**.
See [docs/PLAN.md](docs/PLAN.md) for the design, scene architecture, asset list
and phases.

```
npm install
npm run dev       # http://localhost:5180
npm run build     # type-check and production build
npm test          # adaptive quality and model pipeline rules
npm run assets    # regenerate the placeholder (about a minute)
npm run model     # import a real model from assets/source
npm run rooms     # import interior rooms from assets/source/apartments
npm run rooms:test # rebuild the grey test rooms from the floor plan
npm run plan      # redraw the show home floor plan from its measurements
```

| Address | Shows |
|---|---|
| `/` | The hero |
| `/homes` | The building explorer |
| `/homes/floor-6` | Floor 6, opened |
| `/homes/0603` | Home 0603 |

The web host must serve `index.html` for addresses that aren't files. Availability
and room counts are sample data in `client/src/data/homes.ts`.

Add `?quality=high`, `medium` or `low` to the address to pin a quality tier.
Without it, the site measures its own frame rate and adjusts.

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
`client/src/data/heroShots.ts`.

## Using real interior rooms

The walkthrough isn't open to visitors yet. The artist's brief is
[docs/INTERIOR-SPEC.md](docs/INTERIOR-SPEC.md). Put one room file or several in
`assets/source/apartments/corner-bay`, for example `master.glb`:

```
npm run rooms -- --check                       # check only
npm run rooms                                  # build a private draft
npm run rooms -- --publish --approved "Rev B"  # make it the real room
```

Only the files delivered are replaced, and no code changes. See them with
`npm run dev` at `/dev/rooms?rooms=draft`; missing rooms are filled with grey
test rooms. That page is left out of the public build. Visitors can only be let
in once all eleven files are real.

To undo a draft, delete `client/public/models/apartments/corner-bay/draft` and
`client/src/data/apartment-sets/corner-bay.draft.json`. Do this before deploying
from this computer, as for building drafts.
