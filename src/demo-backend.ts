import type {
  ChatMessage,
  ChatThread,
  ChatToken,
  DescryBackend,
  FileSourceView,
  LineAnchor,
  LineHint,
  ReviewComment,
  SuggestedQuestion,
  Walkthrough,
  WalkthroughLocation,
} from "@meshde/descry-ui";

/** What `export-demo` writes to `demos/<slug>/walkthrough.json`. */
export type DemoBundle = {
  version: 1;
  review: {
    id: string;
    pr_number: number | null;
    pr_title: string;
    pr_url: string;
    base_branch: string;
    head_branch: string;
  };
  walkthrough: Walkthrough;
  files: Record<string, FileSourceView>;
};

/** Where a suggested question is offered: a step's chat, a flow's chat, or
 * a line thread that covers `line`. */
export type DemoQuestionPlace =
  | { flow: number; step: number }
  | { flow: number }
  | { line: LineHint };

/** A suggested question with its pre-written answer. */
export type DemoQuestion = {
  id: string;
  text: string;
  place: DemoQuestionPlace;
  answer: {
    content: string;
    summary?: string;
    proposedComment?: {
      file: string;
      side: "old" | "new";
      start: number;
      end: number;
      body: string;
    };
  };
};

/** The host side of a backend: where the reader is and how to move. */
export type DemoHost = {
  location: WalkthroughLocation;
  navigate: (next: WalkthroughLocation) => void;
  back?: () => void;
};

const TOKEN_DELAY_MS = 20;

function offeredOn(place: DemoQuestionPlace, thread: ChatThread): boolean {
  if ("line" in place) {
    const a = thread.anchor;
    return (
      thread.kind === "line" &&
      a != null &&
      a.file === place.line.file &&
      a.side === place.line.side &&
      a.start <= place.line.line &&
      place.line.line <= a.end
    );
  }
  if ("step" in place) {
    return (
      thread.kind === "step" &&
      thread.flow_index === place.flow &&
      thread.step_index === place.step
    );
  }
  return thread.kind === "flow" && thread.flow_index === place.flow;
}

/** The hunk and text a proposed comment's lines fall in. */
function resolveAnchor(
  walkthrough: Walkthrough,
  file: string,
  side: "old" | "new",
  start: number,
  end: number,
): LineAnchor {
  for (const flow of walkthrough.flows) {
    for (const step of flow.steps) {
      for (const f of step.files) {
        if (f.path !== file) continue;
        for (const hunk of f.hunks) {
          const lines = hunk.lines.filter((l) => {
            const n = side === "new" ? l.new_line : l.old_line;
            return n != null && n >= start && n <= end;
          });
          if (lines.length > 0) {
            return {
              file,
              side,
              start,
              end,
              snippet: lines.map((l) => l.text).join("\n"),
              hunk_index: hunk.index,
            };
          }
        }
      }
    }
  }
  throw new Error(`${file}:${start} isn't in any hunk of this walkthrough`);
}

/**
 * Everything a visitor does in a demo, kept in memory for the life of the
 * page: viewed marks, comments and chat threads. Nothing is saved.
 *
 * The walkthrough is fetched once, on first use. The store outlives any one
 * backend, since the host builds a new backend whenever the location changes.
 */
export function createDemoStore(
  bundleUrl: string,
  questions: DemoQuestion[] = [],
) {
  let bundle: Promise<DemoBundle> | undefined;
  const load = () =>
    (bundle ??= fetch(bundleUrl).then((res) => {
      if (!res.ok) throw new Error(`couldn't load the demo (${res.status})`);
      return res.json() as Promise<DemoBundle>;
    }));

  let nextId = 1;
  const newId = (prefix: string) => `${prefix}-${nextId++}`;
  const viewedSteps = new Set<string>();
  const viewedHunks = new Set<number>();
  let comments: ReviewComment[] = [];
  const threads = new Map<string, ChatThread>();
  const listeners = new Map<string, Set<(token: ChatToken) => void>>();
  const stepKey = (flow: number, step: number) => `${flow}:${step}`;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  function withViewed(walkthrough: Walkthrough): Walkthrough {
    return {
      flows: walkthrough.flows.map((flow, fi) => ({
        ...flow,
        steps: flow.steps.map((step, si) => ({
          ...step,
          viewed: viewedSteps.has(stepKey(fi, si)),
          files: step.files.map((file) => ({
            ...file,
            hunks: file.hunks.map((hunk) => ({
              ...hunk,
              viewed: viewedHunks.has(hunk.index),
            })),
          })),
        })),
      })),
    };
  }

  function newThread(
    reviewId: string,
    kind: ChatThread["kind"],
    flow: number,
    step: number,
    anchor: LineAnchor | null = null,
  ): ChatThread {
    return {
      id: newId("thread"),
      review_id: reviewId,
      flow_index: flow,
      step_index: step,
      kind,
      anchor,
      messages: [],
    };
  }

  function threadWhere(match: (t: ChatThread) => boolean, create: () => ChatThread) {
    for (const t of threads.values()) if (match(t)) return t;
    const created = create();
    threads.set(created.id, created);
    return created;
  }

  function emit(threadId: string, token: Omit<ChatToken, "thread_id">) {
    for (const cb of listeners.get(threadId) ?? []) cb({ thread_id: threadId, ...token });
  }

  function message(role: ChatMessage["role"], content: string): ChatMessage {
    return {
      id: newId("message"),
      role,
      content,
      summary: null,
      proposed_comment: null,
      created_at: Date.now(),
    };
  }

  function backend(host: DemoHost): DescryBackend {
    return {
      ...host,
      getWalkthrough: async () => withViewed((await load()).walkthrough),
      getFileSource: async (path) =>
        (await load()).files[path] ?? {
          new_content: null,
          old_content: null,
          worktree_missing: false,
        },
      setStepViewed: async (flow, step, value, hunkIndices) => {
        if (value) {
          viewedSteps.add(stepKey(flow, step));
          for (const i of hunkIndices) viewedHunks.add(i);
        } else {
          viewedSteps.delete(stepKey(flow, step));
        }
      },
      setHunksViewed: async (hunkIndices, value) => {
        for (const i of hunkIndices) {
          if (value) viewedHunks.add(i);
          else viewedHunks.delete(i);
        }
      },
      comments: {
        list: async () => structuredClone(comments),
        addDraft: async (anchor, body) => {
          const comment: ReviewComment = {
            id: newId("comment"),
            anchor,
            body,
            status: "draft",
            created_at: Date.now(),
            github_url: null,
            source_message_id: null,
          };
          comments = [...comments, comment];
          return structuredClone(comment);
        },
        updateDraft: async (id, body) => {
          comments = comments.map((c) => (c.id === id ? { ...c, body } : c));
        },
        deleteDraft: async (id) => {
          comments = comments.filter((c) => c.id !== id);
        },
        approveProposed: async (messageId) => {
          const { walkthrough } = await load();
          for (const thread of threads.values()) {
            const m = thread.messages.find((m) => m.id === messageId);
            const proposal = m?.proposed_comment;
            if (!m || !proposal) continue;
            const { file, side, start, end, body } = proposal;
            const comment: ReviewComment = {
              id: newId("comment"),
              anchor: resolveAnchor(walkthrough, file, side, start, end),
              body,
              status: "draft",
              created_at: Date.now(),
              github_url: null,
              source_message_id: messageId,
            };
            m.proposed_comment = { ...proposal, approved: true };
            comments = [...comments, comment];
            return structuredClone(comment);
          }
          throw new Error("that answer has no proposed comment");
        },
      },
      chat: {
        getStepThreads: async (flow, step) => {
          const { review } = await load();
          const own = threadWhere(
            (t) => t.kind === "step" && t.flow_index === flow && t.step_index === step,
            () => newThread(review.id, "step", flow, step),
          );
          const lines = [...threads.values()].filter(
            (t) => t.kind === "line" && t.flow_index === flow && t.step_index === step,
          );
          return structuredClone([own, ...lines]);
        },
        getFlowThread: async (flow) => {
          const { review } = await load();
          return structuredClone(
            threadWhere(
              (t) => t.kind === "flow" && t.flow_index === flow,
              () => newThread(review.id, "flow", flow, 0),
            ),
          );
        },
        createLineThread: async (flow, step, anchor) => {
          const { review } = await load();
          const thread = newThread(review.id, "line", flow, step, anchor);
          threads.set(thread.id, thread);
          return structuredClone(thread);
        },
        deleteThread: async (threadId) => {
          threads.delete(threadId);
        },
        send: async (threadId, text) => {
          const thread = threads.get(threadId);
          if (!thread) throw new Error("that thread was deleted");
          const question = questions.find(
            (q) => q.text === text && offeredOn(q.place, thread),
          );
          // Free text is off, so only a suggested question can arrive here.
          if (!question) throw new Error("that question isn't available in the demo");
          thread.messages.push(message("user", text));
          // Let the conversation subscribe before the first word arrives.
          await wait(TOKEN_DELAY_MS * 4);
          for (const word of question.answer.content.split(/(?<=\s)/)) {
            emit(threadId, {
              delta: word,
              done: false,
              error: null,
              agent_not_listening: false,
              progress: null,
            });
            await wait(TOKEN_DELAY_MS);
          }
          const reply: ChatMessage = {
            ...message("assistant", question.answer.content),
            summary: question.answer.summary ?? null,
            proposed_comment: question.answer.proposedComment ?? null,
          };
          thread.messages.push(reply);
          emit(threadId, {
            delta: "",
            done: true,
            error: null,
            agent_not_listening: false,
            progress: null,
          });
          return structuredClone(reply);
        },
        onToken: (threadId, cb) => {
          const set = listeners.get(threadId) ?? new Set();
          set.add(cb);
          listeners.set(threadId, set);
          return () => set.delete(cb);
        },
        freeText: false,
        suggestions: async (thread): Promise<SuggestedQuestion[]> => {
          const asked = new Set(
            thread.messages.filter((m) => m.role === "user").map((m) => m.content),
          );
          return questions
            .filter((q) => offeredOn(q.place, thread) && !asked.has(q.text))
            .map(({ id, text }) => ({ id, text }));
        },
        lineHints: async () =>
          questions.flatMap((q) => ("line" in q.place ? [q.place.line] : [])),
      },
    };
  }

  return { backend };
}

export type DemoStore = ReturnType<typeof createDemoStore>;
