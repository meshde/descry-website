// Builds the site into dist/:
//
// 1. Bundles the demo walkthrough for the browser (src/client.tsx).
// 2. Builds src/render.tsx for Node and renders each demo page to HTML.
// 3. Copies the static pages and assets, adding the demo list to the
//    homepage at its <!-- demos --> marker.
//
// Cloudflare Pages serves dist/ as is. functions/ stays at the repo root,
// where Pages looks for it.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "vite";
import react from "@vitejs/plugin-react";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const ssrOut = join(root, "dist-ssr");

await rm(dist, { recursive: true, force: true });
await rm(ssrOut, { recursive: true, force: true });

// 1. The browser bundle, with a manifest to find its hashed file names.
await build({
  root,
  logLevel: "warn",
  plugins: [react()],
  build: {
    outDir: dist,
    assetsDir: "assets/demo",
    manifest: "demo-manifest.json",
    emptyOutDir: false,
    rollupOptions: { input: join(root, "src/client.tsx") },
  },
});
const manifest = JSON.parse(await readFile(join(dist, "demo-manifest.json"), "utf8"));
const entry = manifest["src/client.tsx"];
const assets = {
  scripts: [`/${entry.file}`],
  styles: (entry.css ?? []).map((f) => `/${f}`),
};
await rm(join(dist, "demo-manifest.json"));

// 2. The page renderer, built for Node.
await build({
  root,
  logLevel: "warn",
  plugins: [react()],
  build: {
    ssr: join(root, "src/render.tsx"),
    outDir: ssrOut,
    rollupOptions: { output: { entryFileNames: "render.mjs" } },
  },
});
const { renderDemoPage, renderDemoEmbed, renderDemoSection, demoSlugs } = await import(
  pathToFileURL(join(ssrOut, "render.mjs")).href
);

for (const slug of demoSlugs) {
  const out = join(dist, "demos", slug);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "index.html"), renderDemoPage(slug, assets));
  await cp(join(root, "demos", slug, "walkthrough.json"), join(out, "walkthrough.json"));
}

// The demo the homepage shows in place, in an iframe.
const homepageDemo = "hono-5556";
await mkdir(join(dist, "demos", homepageDemo, "embed"), { recursive: true });
await writeFile(
  join(dist, "demos", homepageDemo, "embed", "index.html"),
  renderDemoEmbed(homepageDemo, assets),
);

// 3. Static pages and assets.
for (const page of ["features.html", "getting-started.html", "install.sh"]) {
  await cp(join(root, page), join(dist, page));
}
await cp(join(root, "assets"), join(dist, "assets"), { recursive: true });
const home = await readFile(join(root, "index.html"), "utf8");
if (!home.includes("<!-- demos -->")) throw new Error("index.html has no <!-- demos --> marker");
await writeFile(join(dist, "index.html"), home.replace("<!-- demos -->", renderDemoSection()));

await rm(ssrOut, { recursive: true, force: true });
console.log(`built ${demoSlugs.length} demo pages into dist/`);
