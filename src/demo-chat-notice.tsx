import type { ChatNoticeProps } from "@meshde/descry-ui";

/**
 * What every chat in a demo says first: chatting with your agent is an app
 * feature, and how to try the pre-loaded questions instead.
 */
export function makeDemoChatNotice(demoHasLineQuestions: boolean) {
  return function DemoChatNotice({ thread, suggestionCount }: ChatNoticeProps) {
    const hasQuestions =
      (suggestionCount ?? 0) > 0 || thread.messages.some((m) => m.role === "user");
    return (
      <div className="demo-chat-notice">
        In the Descry app, this is where you chat with your coding agent about
        the code. Chat isn't available in this demo.
        {hasQuestions && <> To see how it works, pick one of the pre-loaded questions below.</>}
        {!hasQuestions && demoHasLineQuestions && (
          <>
            {" "}To see it in action, select a line with a pulsing dot{" "}
            <span aria-hidden className="demo-chat-notice-dot" /> and choose Ask
            descry. Those lines come with pre-loaded questions.
          </>
        )}
      </div>
    );
  };
}
