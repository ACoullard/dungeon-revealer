import * as React from "react";
import {
  graphql,
  requestSubscription,
  useLazyLoadQuery,
  useRelayEnvironment,
  useSubscription,
} from "react-relay";
import { ConnectionHandler } from "relay-runtime";
import { Dices, MessageCircle, Settings, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChatUserList } from "./chat-user-list";
import { ChatMessages } from "./chat-messages";
import { ChatSettings } from "./chat-settings";
import { chatSubscription } from "./__generated__/chatSubscription.graphql";
import { chatQuery } from "./__generated__/chatQuery.graphql";
import useSound from "use-sound";
import diceRollSound from "./dice-roll.mp3";
import notificationSound from "./notification.mp3";

import { ChatTextArea } from "./chat-textarea";
import { chatUserUpdateSubscription } from "./__generated__/chatUserUpdateSubscription.graphql";
import { ChatOnlineUserIndicator } from "./chat-online-user-indicator";
import { isAbstractGraphQLMemberType } from "../relay-utilities";
import { chatMessageSoundSubscription } from "./__generated__/chatMessageSoundSubscription.graphql";
import { useSoundSettings } from "../sound-settings";
import { useStaticRef } from "../hooks/use-static-ref";

const AppSubscription = graphql`
  subscription chatSubscription {
    chatMessagesAdded {
      messages {
        id
        ...chatMessage_message
      }
    }
  }
`;

const ChatMessageSoundSubscription = graphql`
  subscription chatMessageSoundSubscription {
    chatMessagesAdded {
      messages {
        __typename
        ... on TextChatMessage {
          containsDiceRoll
        }
      }
    }
  }
`;

const UserUpdateSubscription = graphql`
  subscription chatUserUpdateSubscription {
    userUpdate {
      ... on UserRemoveUpdate {
        __typename
        userId
        usersCount
      }
      ... on UserAddUpdate {
        __typename
        user {
          id
          name
        }
        usersCount
      }
      ... on UserChangeUpdate {
        __typename
        user {
          id
          name
        }
      }
    }
  }
`;

const ChatQuery = graphql`
  query chatQuery {
    ...chatMessages_chat
    # TODO: move this stuff to own pagination/fragment container.
    ...chatUserList_data
    ...chatOnlineUserIndicator_data
    me {
      id
      ...chatSettings_data
    }
  }
`;

export const useChatSoundsAndUnreadCount = (
  chatState: "hidden" | "show",
  isLoggedIn: boolean,
) => {
  const [hasUnreadMessages, setHasUnreadMessages] = React.useState(false);
  const [playDiceRollSound] = useSound(diceRollSound, {
    volume: 0.5,
  });
  const [playNotificationSound] = useSound(notificationSound, {
    volume: 0.5,
  });
  const soundSettings = useSoundSettings();

  const refs = React.useRef({
    playDiceRollSound,
    playNotificationSound,
    chatState,
    soundSettings,
  });

  React.useEffect(() => {
    refs.current = {
      playDiceRollSound,
      playNotificationSound,
      chatState,
      soundSettings,
    };
  });

  const environment = useRelayEnvironment();
  React.useEffect(() => {
    if (!isLoggedIn) {
      return;
    }
    const subscription = requestSubscription<chatMessageSoundSubscription>(
      environment,
      {
        subscription: ChatMessageSoundSubscription,
        variables: {},
        onNext: (data) => {
          if (data) {
            let mode: "dice-roll-message" | "text-message" = "text-message";

            if (
              data.chatMessagesAdded.messages.some(
                (message) => message.containsDiceRoll === true,
              )
            ) {
              mode = "dice-roll-message";
            }

            if (
              mode === "text-message" &&
              refs.current.soundSettings.value === "all"
            ) {
              refs.current.playNotificationSound();
            } else if (
              mode === "dice-roll-message" &&
              refs.current.soundSettings.value !== "none"
            ) {
              refs.current.playDiceRollSound();
            }

            if (refs.current.chatState === "hidden") {
              setHasUnreadMessages(true);
            }
          }
        },
      },
    );
    return () => subscription.dispose();
  }, [environment, isLoggedIn]);

  return [hasUnreadMessages, () => setHasUnreadMessages(false)] as [
    boolean,
    () => void,
  ];
};

export const Chat = React.memo(function Chat({
  toggleShowDiceRollNotes,
}: {
  toggleShowDiceRollNotes: () => void;
}) {
  useSubscription<chatSubscription>(
    useStaticRef(() => ({
      subscription: AppSubscription,
      variables: {},
      updater: (store) => {
        const chat = ConnectionHandler.getConnection(
          store.getRoot(),
          "chatMessages_chat",
        );

        const records = store
          .getRootField("chatMessagesAdded")
          ?.getLinkedRecords("messages");
        if (!chat || !records) return;

        for (const chatMessage of records) {
          const edge = ConnectionHandler.createEdge(
            store,
            chat,
            chatMessage,
            "ChatMessage",
          );
          ConnectionHandler.insertEdgeAfter(chat, edge);
        }
      },
    })),
  );

  useSubscription<chatUserUpdateSubscription>(
    useStaticRef(() => ({
      subscription: UserUpdateSubscription,
      variables: {},
      updater: (store) => {
        const users = ConnectionHandler.getConnection(
          store.getRoot(),
          "chatUserList_users",
        );

        const updateRecord = store.getRootField("userUpdate");
        const root = store.getRoot();

        if (!users || !updateRecord) return;

        // see https://github.com/relay-tools/relay-compiler-language-typescript/issues/186
        if (isAbstractGraphQLMemberType(updateRecord, "UserAddUpdate")) {
          const edge = ConnectionHandler.createEdge(
            store,
            users,
            updateRecord.getLinkedRecord("user"),
            "User",
          );
          ConnectionHandler.insertEdgeAfter(users, edge);
          root.setValue(updateRecord.getValue("usersCount"), "usersCount");
        } else if (
          isAbstractGraphQLMemberType(updateRecord, "UserRemoveUpdate")
        ) {
          const userId = updateRecord.getValue("userId");
          ConnectionHandler.deleteNode(users, userId);
          root.setValue(updateRecord.getValue("usersCount"), "usersCount");
        }
      },
    })),
  );

  const data = useLazyLoadQuery<chatQuery>(ChatQuery, {});

  return (
    <Tabs
      defaultValue="chat"
      className="h-full gap-3 bg-background p-3 text-xs"
      onContextMenu={(ev) => {
        ev.stopPropagation();
      }}
    >
      <TabsList className="w-full">
        <TabsTrigger value="chat" className="text-xs">
          <MessageCircle /> Chat
        </TabsTrigger>
        <TabsTrigger value="users" className="text-xs">
          <Users /> Users (<ChatOnlineUserIndicator data={data} />)
        </TabsTrigger>
        <TabsTrigger value="settings" className="text-xs">
          <Settings /> Settings
        </TabsTrigger>
      </TabsList>
      <TabsContent value="chat" className="flex min-h-0 flex-col gap-2">
        <ChatMessages chat={data} />
        <ChatTextArea />
        <Button
          variant="ghost"
          size="sm"
          className="self-start text-muted-foreground"
          onClick={toggleShowDiceRollNotes}
        >
          <Dices /> Dice Roll Notes
        </Button>
      </TabsContent>
      <TabsContent value="users" className="overflow-y-auto">
        <ChatUserList data={data} />
      </TabsContent>
      <TabsContent value="settings">
        <ChatSettings data={data.me} />
      </TabsContent>
    </Tabs>
  );
});
