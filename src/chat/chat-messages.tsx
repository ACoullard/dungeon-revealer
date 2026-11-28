import React from "react";
import { useFragment } from "relay-hooks";
import styled from "@emotion/styled";
import { graphql } from "react-relay";
import { ListProps, Virtuoso, VirtuosoHandle } from "react-virtuoso";
import { chatMessages_chat$key } from "./__generated__/chatMessages_chat.graphql";
import { ChatMessage } from "./chat-message";
import { ButtonBadge, IconButton } from "../chat-toggle-button";
import * as Icon from "../feather-icons";

const ChatMessageContainer = styled.div`
  position: relative;
  height: 100%;
`;

const FollowButtonContainer = styled.div<{ isVisible: boolean }>`
  position: absolute;
  right: 24px;
  bottom: 12px;
  opacity: ${(p) => (p.isVisible ? "1" : "0")};
`;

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
    <ChatMessageContainer>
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
      <FollowButtonContainer isVisible={showButton}>
        <IconButton
          colorVariant="green"
          onClick={() =>
            virtuosoRef.current?.scrollToIndex({
              index: chat.edges.length - 1,
            })
          }
        >
          <Icon.ChevronDown />
          {hasNewMessage ? <ButtonBadge /> : null}
        </IconButton>
      </FollowButtonContainer>
    </ChatMessageContainer>
  );
};
