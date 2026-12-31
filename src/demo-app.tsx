import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  DescryProvider,
  ReviewWalkthrough,
  type WalkthroughLocation,
} from "@meshde/descry-ui";
import { createDemoStore, type DemoQuestion } from "./demo-backend";
import { makeDemoChatNotice } from "./demo-chat-notice";

/** Reports the tour as already seen, so it only starts when asked for. */
const TOUR_ALWAYS_SEEN = {
  get: async () => true,
  set: async () => {},
};

/**
 * The live walkthrough for one demo. Each move is also a browser history
 * entry, so the browser's Back button or a phone's back gesture steps back
 * through the walkthrough. The URL itself doesn't change.
 *
 * It starts on the flow list, which only the narrow layout shows. The full
 * layout opens the first flow, as before.
 */
export function DemoApp({
  slug,
  bundleUrl,
  baseBranch,
  questions = [],
  tourOnRequest = false,
}: {
  slug: string;
  bundleUrl: string;
  baseBranch: string;
  questions?: DemoQuestion[];
  /** The tour never starts by itself, only from the walkthrough's own
   * tour button. The homepage embed uses this, so the tour doesn't open
   * before the visitor has reached the demo. */
  tourOnRequest?: boolean;
}) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  const [store] = useState(() => createDemoStore(bundleUrl, questions));
  const [history, setHistory] = useState<WalkthroughLocation[]>([
    { flow: 0, step: 0, view: "overview", list: true },
  ]);
  const location = history[history.length - 1];

  // How deep the browser's history entry for the current location is.
  const depth = useRef(0);
  useEffect(() => {
    depth.current = history.length - 1;
  }, [history]);
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, descryDepth: 0 }, "");
    const onPopState = (e: PopStateEvent) => {
      const to = typeof e.state?.descryDepth === "number" ? e.state.descryDepth : 0;
      setHistory((h) => h.slice(0, to + 1));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const navigate = useCallback((next: WalkthroughLocation) => {
    setHistory((h) => [...h, next]);
    window.history.pushState({ descryDepth: depth.current + 1 }, "");
  }, []);
  // Goes through the browser, so its history and ours stay in step.
  const back = useCallback(() => window.history.back(), []);
  const canGoBack = history.length > 1;

  const backend = useMemo(() => {
    const b = store.backend({ location, navigate, back: canGoBack ? back : undefined });
    return tourOnRequest ? { ...b, tourSeen: TOUR_ALWAYS_SEEN } : b;
  }, [store, location, navigate, back, canGoBack, tourOnRequest]);
  const slots = useMemo(
    () => ({
      ChatNotice: makeDemoChatNotice(questions.some((q) => "line" in q.place)),
    }),
    [questions],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <DescryProvider backend={backend} slots={slots}>
        <ReviewWalkthrough
          review={{ id: slug, pr_number: null, base_branch: baseBranch }}
          adaptive
        />
      </DescryProvider>
    </QueryClientProvider>
  );
}
