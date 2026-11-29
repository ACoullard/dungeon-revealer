import * as React from "react";
import { graphql, useFragment } from "react-relay";
import MarkdownView from "react-showdown";
import _sanitizeHtml from "sanitize-html";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { IconButton } from "@/components/icon-button";
import { useNoteWindowActions } from "../dm-area/token-info-aside";
import { SharableImage } from "../dm-area/components/sharable-image";
import { chatMessageComponents } from "../user-content-components";
import type {
  chatMessage_message$data,
  chatMessage_message$key,
} from "./__generated__/chatMessage_message.graphql";
import { chatMessage_SharedResourceChatMessageFragment$key } from "./__generated__/chatMessage_SharedResourceChatMessageFragment.graphql";
import { DiceRoll, FormattedDiceRoll } from "./formatted-dice-roll";

const Container = (props: { children: React.ReactNode }) => (
  <div className="pb-1 *:leading-6">{props.children}</div>
);

const AuthorName = (props: { children: React.ReactNode }) => (
  <div className="font-bold">{props.children}</div>
);

const { sanitizeHtml } = (() => {
  const allowedTags = [
    "div",
    "blockquote",
    "span",
    "em",
    "strong",
    "pre",
    "code",
    "img",
    "FormattedDiceRoll",
  ];

  const allowedAttributes: Record<string, Array<string>> = {
    span: ["style"],
    div: ["style"],
    img: ["src"],
    FormattedDiceRoll: ["index", "reference"],
  };

  for (const [name, config] of Object.entries(chatMessageComponents)) {
    if (typeof config === "function") {
      allowedTags.push(name);
      continue;
    }
    if (typeof config === "object") {
      if (config.allowedAttributes != null) {
        allowedAttributes[name] = config.allowedAttributes;
        allowedTags.push(name);
      }
    }
  }

  const sanitizeHtml = (html: string) =>
    _sanitizeHtml(html, {
      allowedTags,
      allowedAttributes,
      transformTags: {
        // since our p element could also contain div elements and that makes react/the browser go brrrt
        // we simply convert them to div elements for now
        // in the future we might have a better solution.
        p: "div",
      },
      selfClosing: ["FormattedDiceRoll"],
      parser: {
        lowerCaseTags: false,
      },
    });

  return { sanitizeHtml };
})();

const TextRenderer = ({ text }: { text: string }) => {
  return <MarkdownView markdown={text} sanitizeHtml={sanitizeHtml} />;
};

type DiceRollResultArray = Extract<
  chatMessage_message$data,
  { __typename: "UserChatMessage" }
>["diceRolls"];

export type DiceRollType = DiceRollResultArray[number];

type DiceRollResultContextValue = {
  diceRolls: DiceRollResultArray;
  referencedDiceRolls: DiceRollResultArray;
};

export const DiceRollResultContext =
  React.createContext<DiceRollResultContextValue>(
    // TODO: Use context that throws by default
    undefined as any,
  );

const UserMessageRenderer = ({
  authorName,
  content,
  diceRolls,
  referencedDiceRolls,
}: {
  authorName: string;
  content: string;
  diceRolls: DiceRollResultArray;
  referencedDiceRolls: DiceRollResultArray;
}) => {
  const markdown = React.useMemo(
    () =>
      content.replace(
        /{(r)?(\d*)}/g,
        // prettier-ignore
        (_, isReferenced, index) => `<FormattedDiceRoll index="${index}"${isReferenced ? ` reference="yes"` : ``} />`,
      ),
    [content],
  );

  return (
    <DiceRollResultContext.Provider value={{ diceRolls, referencedDiceRolls }}>
      <Container>
        <div className="flex items-center justify-between">
          <AuthorName>{authorName}: </AuthorName>
          {diceRolls.length || referencedDiceRolls.length ? (
            <Popover>
              <PopoverTrigger asChild>
                <IconButton label="Dice roll details" size="icon-xs">
                  <Info />
                </IconButton>
              </PopoverTrigger>
              <PopoverContent side="left" className="w-80">
                <h3 className="mb-2 text-sm font-semibold">Dice Rolls</h3>
                <table className="w-full text-xs">
                  <thead className="text-left text-muted-foreground">
                    <tr>
                      <th className="py-1 font-medium">ID</th>
                      <th className="py-1 font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...diceRolls, ...referencedDiceRolls].map((roll) => (
                      <tr key={roll.rollId} className="border-t">
                        <td className="py-1 pr-2">
                          <code className="rounded-sm bg-muted px-1 font-mono">
                            {roll.rollId}
                          </code>
                        </td>
                        <td className="py-1">
                          <DiceRoll diceRoll={roll} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </PopoverContent>
            </Popover>
          ) : null}
        </div>
        <MarkdownView
          markdown={markdown}
          components={{ ...chatMessageComponents, FormattedDiceRoll }}
          sanitizeHtml={sanitizeHtml}
          options={{
            simpleLineBreaks: true,
          }}
        />
      </Container>
    </DiceRollResultContext.Provider>
  );
};

const ChatMessage_SharedResourceChatMessageFragment = graphql`
  fragment chatMessage_SharedResourceChatMessageFragment on SharedResourceChatMessage {
    __typename
    authorName
    resource {
      ... on Note {
        __typename
        id
        documentId
        title
        contentPreview
      }
      ... on Image {
        __typename
        id
        imageId
      }
    }
  }
`;

const NotePreview = ({
  documentId,
  title,
  contentPreview,
}: {
  documentId: string;
  title: string;
  contentPreview: string;
}) => {
  const noteWindowActions = useNoteWindowActions();
  return (
    <div className="flex flex-col gap-1 rounded-md border p-2">
      <div className="font-bold">{title}</div>
      <div className="line-clamp-3 text-muted-foreground">{contentPreview}</div>
      <Button
        size="xs"
        className="self-start"
        onClick={() => noteWindowActions.focusOrShowNoteInNewWindow(documentId)}
      >
        Show
      </Button>
    </div>
  );
};

const SharedResourceRenderer = ({
  message: messageKey,
}: {
  message: chatMessage_SharedResourceChatMessageFragment$key;
}) => {
  const message = useFragment(
    ChatMessage_SharedResourceChatMessageFragment,
    messageKey,
  );

  let resourceContent: React.ReactNode = <strong>Content unavailable</strong>;

  if (message.resource) {
    switch (message.resource.__typename) {
      case "Note":
        resourceContent = (
          <NotePreview
            documentId={message.resource.documentId}
            title={message.resource.title}
            contentPreview={message.resource.contentPreview}
          />
        );
        break;
      case "Image":
        resourceContent = <SharableImage id={message.resource.imageId} />;
    }
  }

  return (
    <Container>
      <AuthorName>{message.authorName} shared </AuthorName>
      {resourceContent}
    </Container>
  );
};

export const ChatMessage = React.memo(
  (props: { message: chatMessage_message$key }) => {
    const message = useFragment(ChatMessageFragment, props.message);
    return <ChatMessageRenderer message={message} />;
  },
);

const ChatMessageRenderer = (props: { message: chatMessage_message$data }) => {
  const { message } = props;
  switch (message.__typename) {
    case "UserChatMessage":
      return (
        <UserMessageRenderer
          authorName={message.authorName}
          content={message.content}
          diceRolls={message.diceRolls}
          referencedDiceRolls={message.referencedDiceRolls}
        />
      );
    case "OperationalChatMessage":
      return (
        <Container>
          <TextRenderer text={message.content} />
        </Container>
      );
    case "SharedResourceChatMessage":
      return message.sharedResource ? (
        <SharedResourceRenderer message={message.sharedResource} />
      ) : null;
    default:
      return null;
  }
};

const ChatMessageFragment = graphql`
  fragment chatMessage_message on ChatMessage {
    ... on UserChatMessage {
      __typename
      authorName
      content
      diceRolls {
        rollId
        result
        detail {
          ... on DiceRollOperatorNode {
            __typename
            content
          }
          ... on DiceRollConstantNode {
            __typename
            content
          }
          ... on DiceRollOpenParenNode {
            __typename
            content
          }
          ... on DiceRollCloseParenNode {
            __typename
            content
          }
          ... on DiceRollDiceRollNode {
            __typename
            content
            rollResults {
              dice
              result
              category
              crossedOut
            }
          }
        }
      }
      referencedDiceRolls {
        rollId
        result
        detail {
          ... on DiceRollOperatorNode {
            __typename
            content
          }
          ... on DiceRollConstantNode {
            __typename
            content
          }
          ... on DiceRollOpenParenNode {
            __typename
            content
          }
          ... on DiceRollCloseParenNode {
            __typename
            content
          }
          ... on DiceRollDiceRollNode {
            __typename
            content
            rollResults {
              dice
              result
              category
              crossedOut
            }
          }
        }
      }
    }
    ... on OperationalChatMessage {
      __typename
      content
    }
    ... on SharedResourceChatMessage {
      __typename
      ...chatMessage_SharedResourceChatMessageFragment
        @alias(as: "sharedResource")
    }
  }
`;
