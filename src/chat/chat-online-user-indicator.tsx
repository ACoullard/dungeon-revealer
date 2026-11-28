import * as React from "react";
import { useFragment } from "relay-hooks";
import graphql from "babel-plugin-relay/macro";
import { chatOnlineUserIndicator_data$key } from "./__generated__/chatOnlineUserIndicator_data.graphql";

const ChatOnlineUserIndicatorFragment = graphql`
  fragment chatOnlineUserIndicator_data on Query {
    usersCount
  }
`;

export const ChatOnlineUserIndicator = (props: {
  data: chatOnlineUserIndicator_data$key;
}) => {
  const data = useFragment(ChatOnlineUserIndicatorFragment, props.data);
  return <>{data.usersCount} Online</>;
};
