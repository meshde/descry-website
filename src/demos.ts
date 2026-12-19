/** A walkthrough of a real open-source pull request, shown as a live demo. */
export type Demo = {
  /** The folder under `demos/` and the page's URL, `/demos/<slug>/`. */
  slug: string;
  /** `owner/name` on GitHub. */
  repo: string;
  prNumber: number;
  /** The PR's own title. */
  title: string;
  /** One sentence on what the PR does, for the homepage card. */
  summary: string;
  language: string;
  /** The branch the PR was merged into, which labels the "before" side. */
  baseBranch: string;
  /** The repo's license, credited on the demo page. */
  license: string;
};

/** In the order the homepage lists them. */
export const DEMOS: Demo[] = [
  {
    slug: "tanstack-query-12715",
    repo: "TanStack/query",
    prNumber: 12715,
    title: "feat(query-core)!: make server timers opt-in",
    summary:
      "Stops server-side rendering from holding on to each request's memory, by turning off timers on the server by default.",
    language: "TypeScript",
    baseBranch: "query-v6",
    license: "MIT",
  },
  {
    slug: "hono-5693",
    repo: "honojs/hono",
    prNumber: 5693,
    title: "feat(handler): add `hono/handler` and `composeHandlers()`",
    summary:
      "Adds a way to bundle middleware and a handler into one value, which the app still registers part by part.",
    language: "TypeScript",
    baseBranch: "v5",
    license: "MIT",
  },
  {
    slug: "axum-3981",
    repo: "tokio-rs/axum",
    prNumber: 3981,
    title: "feat: make nesting handle trailing slashes better",
    summary:
      "Lets a nested router choose what /prefix and /prefix/ each do, ending a long-standing source of confusion.",
    language: "Rust",
    baseBranch: "main",
    license: "MIT",
  },
  {
    slug: "deno-36909",
    repo: "denoland/deno",
    prNumber: 36909,
    title:
      "perf(install): keep a copy of the lockfile in node_modules to avoid re-resolving",
    summary:
      "Rebuilds a deleted deno.lock from a copy kept in node_modules, so reinstalling skips the registry.",
    language: "Rust",
    baseBranch: "main",
    license: "MIT",
  },
  {
    slug: "flask-5736",
    repo: "pallets/flask",
    prNumber: 5736,
    title: "support call template_filter without parens",
    summary:
      "Lets the template filter, test and global decorators be used without parentheses, on apps and blueprints.",
    language: "Python",
    baseBranch: "main",
    license: "BSD-3-Clause",
  },
];

export const prUrl = (demo: Demo) =>
  `https://github.com/${demo.repo}/pull/${demo.prNumber}`;
