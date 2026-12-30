import { useCallback, useMemo, useState } from "react";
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

/** The live walkthrough for one demo. Location history lives in memory, so
 * the walkthrough's own Back control works without touching the URL. */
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
    { flow: 0, step: 0, view: "overview" },
  ]);
  const location = history[history.length - 1];
  const navigate = useCallback(
    (next: WalkthroughLocation) => setHistory((h) => [...h, next]),
    [],
  );
  const back = useCallback(() => setHistory((h) => h.slice(0, -1)), []);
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
        />
      </DescryProvider>
    </QueryClientProvider>
  );
}
