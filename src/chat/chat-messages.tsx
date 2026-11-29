import * as React from "react";
import { graphql, useFragment } from "react-relay";
import { ListProps, Virtuoso, VirtuosoHandle } from "react-virtuoso";
import { chatMessages_chat$key } from "./__generated__/chatMessages_chat.graphql";
import { ChatMessage } from "./chat-message";
import { ChevronDown } from "lucide-react";
import { IconButton } from "@/components/icon-button";
import { cn } from "@/lib/utils";

// Fetching more is not implemented. The connection exists so that new messages
// can be added to it via the ConnectionHandler.
const ChatMessagesFragment = graphql`
  fragment chatMessages_chat on Query
  @argumentDefinitions(
    count: { type: "Int", defaultValue: 10 }
    cursor: { type: "ID" }
  ) {
    chat(first: $count, after: $cursor) @connection(key: "chatMessages_chat") {
      edges {
        node {
          ...chatMessage_message
        }
      }
    }
  }
`;

export const ChatMessages = (props: { chat: chatMessages_chat$key }) => {
  const { chat } = useFragment(ChatMessagesFragment, props.chat);
  const [atBottom, setAtBottom] = React.useState(false);
  const showButtonTimeoutRef = React.useRef<(() => void) | null>(null);
  const [showButton, setShowButton] = React.useState(false);

  React.useEffect(
    () => () => {
      showButtonTimeoutRef.current?.();
    },
    [],
  );

  React.useEffect(() => {
    showButtonTimeoutRef.current?.();
    if (!atBottom) {
      const timeout = setTimeout(() => setShowButton(true), 500);
      showButtonTimeoutRef.current = () => clearTimeout(timeout);
    } else {
      setShowButton(false);
    }
  }, [atBottom]);

  const initialEdgeLength = React.useRef(chat.edges.length);
  const [hasNewMessage, setHasNewMessages] = React.useState(false);

  React.useEffect(() => {
    if (showButton) {
      setHasNewMessages(chat.edges.length > initialEdgeLength.current);
    }
    initialEdgeLength.current = chat.edges.length;
  }, [showButton, chat.edges.length]);

  const virtuosoRef = React.useRef<VirtuosoHandle | null>(null);
  /**
   * Virtuoso does not continue to follow the output when the window is minimized/ tab is switched.
   * We work around this by checking whether the output is following when the window is hidden
   * and scrolling to the last item when the window/tab becomes active again.
   */
  const atBottomRef = React.useRef(atBottom);
  React.useEffect(() => {
    atBottomRef.current = atBottom;
  });
  React.useEffect(() => {
    let isAtBottomWhenHidden = atBottomRef.current;
    const listener = () => {
      if (window.document.visibilityState === "hidden") {
        isAtBottomWhenHidden = atBottomRef.current;
      } else if (isAtBottomWhenHidden) {
        virtuosoRef.current?.scrollToIndex(initialEdgeLength.current);
      }
    };
    window.document.addEventListener("visibilitychange", listener, false);
    return () => {
      window.document.removeEventListener("visibilitychange", listener, false);
    };
  }, []);

  return (
    <div className="relative min-h-0 flex-1">
      <Virtuoso
        ref={virtuosoRef}
        initialTopMostItemIndex={chat.edges.length - 1}
        data={chat.edges}
        followOutput={true}
        atBottomStateChange={(bottom) => {
          setAtBottom(bottom);
        }}
        itemContent={(_, edge) => {
          return <ChatMessage message={edge.node} />;
        }}
        components={React.useMemo(
          () => ({
            List: React.forwardRef<HTMLDivElement, Omit<ListProps, "ref">>(
              ({ children, ...props }, ref) => (
                <div
                  {...props}
                  style={{
                    ...props.style,
                    paddingRight: 10,
                  }}
                  ref={ref}
                >
                  {children}
                </div>
              ),
            ),
          }),
          [],
        )}
      />
      <div
        className={cn(
          "absolute right-6 bottom-3 transition-opacity",
          showButton ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <IconButton
          label={hasNewMessage ? "Scroll to new messages" : "Scroll to bottom"}
          variant="default"
          className="relative shadow-md"
          tabIndex={showButton ? undefined : -1}
          onClick={() =>
            virtuosoRef.current?.scrollToIndex({
              index: chat.edges.length - 1,
            })
          }
        >
          <ChevronDown />
          {hasNewMessage ? (
            <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-destructive" />
          ) : null}
        </IconButton>
      </div>
    </div>
  );
};
