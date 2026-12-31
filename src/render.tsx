import { renderToStaticMarkup } from "react-dom/server";
import { DEMOS, prUrl, type Demo } from "./demos";
import { LANGUAGE_LOGOS } from "./language-logos";

/** The script and stylesheets the build produced for the demo pages. */
export type ClientAssets = { scripts: string[]; styles: string[] };

function SiteHeader() {
  return (
    <header className="site">
      <div className="wrap bar">
        <a className="brand" href="/">
          <img src="/assets/icon.png" alt="" />
          Descry
        </a>
        <nav className="primary">
          <a href="/features.html">Features</a>
          <a href="/getting-started.html">Getting started</a>
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <a
            className="btn btn-ghost"
            href="https://github.com/meshde/descry-releases/issues/new"
          >
            Report an issue
          </a>
          <a className="btn btn-accent" href="/getting-started.html">
            Get started
          </a>
        </div>
      </div>
    </header>
  );
}

function DemoPage({ demo, assets }: { demo: Demo; assets: ClientAssets }) {
  const description = `A Descry walkthrough of ${demo.repo} #${demo.prNumber}: ${demo.summary}`;
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{`${demo.repo} #${demo.prNumber} — a Descry walkthrough`}</title>
        <meta name="description" content={description} />
        <link rel="icon" href="/assets/icon.png" />
        {/* The library's styles first, so the site's own header styles win. */}
        {assets.styles.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        <link rel="stylesheet" href="/assets/styles.css" />
        <script src="/assets/analytics.js" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;650;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="demo-page">
          <SiteHeader />
          <div className="demo-intro">
            <h1>{demo.title}</h1>
            <span>
              <a href={prUrl(demo)} target="_blank" rel="noopener">
                {demo.repo} #{demo.prNumber}
              </a>{" "}
              · Code from {demo.repo}, {demo.license} license.
              <span className="demo-intro-more">
                {" "}
                This is a live Descry walkthrough: click around as you would in
                the app.
              </span>
            </span>
          </div>
          <div
            id="demo-root"
            data-slug={demo.slug}
            data-bundle-url={`/demos/${demo.slug}/walkthrough.json`}
            data-base-branch={demo.baseBranch}
          />
        </div>
        {assets.scripts.map((src) => (
          <script key={src} type="module" src={src} />
        ))}
      </body>
    </html>
  );
}

/** One demo's whole page. */
export function renderDemoPage(slug: string, assets: ClientAssets): string {
  const demo = DEMOS.find((d) => d.slug === slug);
  if (!demo) throw new Error(`no demo called ${slug}`);
  return `<!doctype html>\n${renderToStaticMarkup(<DemoPage demo={demo} assets={assets} />)}\n`;
}

/** One demo on its own, with no site header, for the homepage to show in
 * an iframe. The iframe keeps the walkthrough's styles off the homepage.
 * Its tour only starts from the walkthrough's tour button. */
function DemoEmbed({ demo, assets }: { demo: Demo; assets: ClientAssets }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{`${demo.repo} #${demo.prNumber} — a Descry walkthrough`}</title>
        <meta name="robots" content="noindex" />
        {assets.styles.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        <link rel="stylesheet" href="/assets/styles.css" />
        <script src="/assets/analytics.js" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;650;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="demo-page">
          <div
            id="demo-root"
            data-slug={demo.slug}
            data-bundle-url={`/demos/${demo.slug}/walkthrough.json`}
            data-base-branch={demo.baseBranch}
            data-tour-on-request=""
          />
        </div>
        {assets.scripts.map((src) => (
          <script key={src} type="module" src={src} />
        ))}
      </body>
    </html>
  );
}

/** One demo's embed page, served at `/demos/<slug>/embed/`. */
export function renderDemoEmbed(slug: string, assets: ClientAssets): string {
  const demo = DEMOS.find((d) => d.slug === slug);
  if (!demo) throw new Error(`no demo called ${slug}`);
  return `<!doctype html>\n${renderToStaticMarkup(<DemoEmbed demo={demo} assets={assets} />)}\n`;
}

/** A language's logo, named for screen readers and on hover. A language
 * without a logo shows its name instead. */
function LanguageLogo({ language }: { language: string }) {
  const path = LANGUAGE_LOGOS[language];
  if (!path) return <>{language}</>;
  return (
    <svg className="pr-lang-logo" viewBox="0 0 24 24" role="img" aria-label={language}>
      <title>{language}</title>
      <path d={path} />
    </svg>
  );
}

/** The homepage section that lists every demo, as a pull request list. */
export function renderDemoSection(): string {
  return renderToStaticMarkup(
    <section className="home-section" data-section="demos">
      <div className="wrap">
        <h2>Try it on a project you know</h2>
        <p className="home-sub">
          Every one is a real merged pull request from Flask, Deno, Axum,
          TanStack Query or Hono, walked through by Descry.
        </p>
        <ul id="demo-list" className="pr-list">
          {DEMOS.map((demo) => (
            <li key={demo.slug}>
              <a className="pr-row" href={`/demos/${demo.slug}/`}>
                <span className="pr-title">{demo.title}</span>
                <span className="pr-repo">
                  {demo.repo} <span className="pr-num">#{demo.prNumber}</span>
                </span>
                <span className="pr-lang">
                  <LanguageLogo language={demo.language} />
                </span>
                <span className="pr-sum">{demo.summary}</span>
              </a>
            </li>
          ))}
        </ul>
        {/* Shown by the homepage script, which collapses the list to its
            first rows. Without it, every pull request stays visible. */}
        <div className="demo-more" hidden>
          <button type="button" aria-expanded="false" aria-controls="demo-list">
            <span className="label">Show more</span>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 6l4 4 4-4" />
            </svg>
          </button>
        </div>
      </div>
    </section>,
  );
}

export const demoSlugs = DEMOS.map((d) => d.slug);
