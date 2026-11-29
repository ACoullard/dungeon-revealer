import * as React from "react";
import { graphql, useFragment } from "react-relay";
import { chatUserList_data$key } from "./__generated__/chatUserList_data.graphql";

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
    <ul className="flex flex-col gap-1">
      {users.edges.map((edge) => (
        <li key={edge.node.id} className="py-1 font-bold">
          {edge.node.name}
        </li>
      ))}
    </ul>
  );
};
