# descry-website

Marketing site for [Descry](https://github.com/meshde/erudite-x) — a desktop app that turns a diff
into a navigable, flow-based walkthrough.

Pages:

- `index.html` — landing page. The build adds the live demo list at its
  `<!-- demos -->` marker.
- `features.html` — feature breakdown
- `getting-started.html` — install + first walkthrough, both review paths
- `/demos/<slug>/` — a live walkthrough of a real open-source PR, generated
  from `demos/<slug>/walkthrough.json` and `src/demos.ts`

Theme (colors, radius, font) is copied verbatim from the app's own
`app/src/styles.css` dark-mode tokens in the main `erudite-x` repo, so the
site matches the product.

## Building

The demo pages use the walkthrough UI from `@meshde/descry-ui`, a private
package on GitHub Packages. Installing it needs a GitHub token with
`read:packages` in `NODE_AUTH_TOKEN`:

```sh
NODE_AUTH_TOKEN=<token> npm ci
npm run build     # writes dist/
npm run preview   # builds, then serves dist/ at http://localhost:8080
```

`scripts/build.mjs` renders each demo page to HTML at build time. The
walkthrough itself runs in the browser, with everything a visitor does kept
in memory.

Cloudflare Pages runs `npm ci && npm run build` and serves `dist/`, with
`NODE_AUTH_TOKEN` set in the project's environment variables. `functions/`
stays at the repo root, where Pages looks for it.

## Adding a demo

1. Generate the walkthrough in the Descry app, then export it from the
   `erudite-x` repo, in `app/src-tauri/`:
   ```sh
   cargo run --bin export-demo -- <review-id> <slug> <this-repo>/demos/<slug>
   ```
2. Add the demo to `src/demos.ts`.
