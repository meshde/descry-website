import { createRoot } from "react-dom/client";
import "@meshde/descry-ui/styles.css";
import "./demo.css";
import { DemoApp } from "./demo-app";

// The page is rendered at build time with an empty mount point. The
// walkthrough itself only runs in the browser, since it loads the demo's
// data on demand.
const root = document.getElementById("demo-root");
if (root) {
  const { slug, bundleUrl, baseBranch, tourOnRequest } = root.dataset;
  createRoot(root).render(
    <DemoApp
      slug={slug!}
      bundleUrl={bundleUrl!}
      baseBranch={baseBranch!}
      tourOnRequest={tourOnRequest !== undefined}
    />,
  );
}
