# Oriel

A 3D property site built on React, Three.js and React Three Fiber. "Oriel" and
its homes are fictional, and the building is a **generated placeholder model**.
See [docs/PLAN.md](docs/PLAN.md) for the design, scene architecture, asset list
and phases.

```
npm install
npm run dev       # http://localhost:5180
npm run build     # type-check and production build
npm test          # adaptive quality rules
npm run assets    # regenerate models and textures (about a minute)
```

Add `?quality=high`, `medium` or `low` to the address to pin a quality tier.
Without it, the site measures its own frame rate and adjusts.

To use a real architectural model, replace the files in `client/public/models`
and follow the node contract in the plan.
