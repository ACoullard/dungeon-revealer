import * as React from "react";
import { useFragment } from "relay-hooks";
import graphql from "babel-plugin-relay/macro";
import { chatUserList_data$key } from "./__generated__/chatUserList_data.graphql";
import styled from "@emotion/styled/macro";

const ChatUser = styled.div`
  padding-top: 4px;
  padding-bottom: 4px;
  font-weight: bold;
`;

// Fetching more is not implemented. The connection exists so that new users
// can be added to it via the ConnectionHandler.
const ChatUserListFragment = graphql`
  fragment chatUserList_data on Query
  @argumentDefinitions(
    count: { type: "Int", defaultValue: 10 }
    cursor: { type: "ID" }
  ) {
    users(first: $count, after: $cursor)
      @connection(key: "chatUserList_users") {
      edges {
        cursor
        node {
          id
          name
        }
      }
    }
  }
`;

export const ChatUserList = (props: { data: chatUserList_data$key }) => {
  const { users } = useFragment(ChatUserListFragment, props.data);
  return (
    <>
      {users.edges.map((edge) => (
        <ChatUser key={edge.node.id}>{edge.node.name}</ChatUser>
      ))}
    </>
  );
};
