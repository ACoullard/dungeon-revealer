import { buildGraphQLSchema } from "gqtx";
import { GraphQLLiveDirective } from "@n1ru4l/graphql-live-query";
import { specifiedDirectives } from "graphql";
import { t } from "./types-factory";
export type { GraphQLContextType, PubSubConfig } from "./types-factory";
import * as RelaySpecModule from "./modules/relay-spec";
import * as DiceRollerChatModule from "./modules/dice-roller-chat";
import * as UserModule from "./modules/user";
import * as NotesModule from "./modules/notes";
import * as TokenImageModule from "./modules/token-image";
import * as MapModule from "./modules/map";
import * as CompendiumModule from "./modules/compendium";
import * as TokenBagModule from "./modules/token-bag";
import * as DisplayModule from "./modules/display";

const nodeField = t.field({
  name: "node",
  type: RelaySpecModule.GraphQLNodeInterface,
  args: {
    id: t.arg(t.NonNullInput(t.ID)),
  },
  resolve: (_, args, context) => {
    const parts = RelaySpecModule.decodeId(args.id);
    if (parts === null) return null;
    const [version, type, id] = parts;
    if (version !== RelaySpecModule.API_VERSION) return null;
    switch (type) {
      case NotesModule.NOTE_URI:
        return NotesModule.resolveNote(context, id);
      case TokenImageModule.TOKEN_IMAGE_URI:
        return TokenImageModule.resolveTokenImage(context, id);
      case TokenBagModule.TOKEN_BAG_ITEM_URI:
        return TokenBagModule.resolveTokenBagItem(context, id);
    }
    return null;
  },
});

const Query = t.queryType({
  fields: () => [
    ...DiceRollerChatModule.queryFields,
    ...UserModule.queryFields,
    ...NotesModule.queryFields,
    ...TokenImageModule.queryFields,
    ...MapModule.queryFields,
    ...CompendiumModule.queryFields,
    ...TokenBagModule.queryFields,
    ...DisplayModule.queryFields,
    nodeField,
  ],
});

const Subscription = t.subscriptionType({
  fields: () => [
    ...UserModule.subscriptionFields,
    ...DiceRollerChatModule.subscriptionFields,
    ...NotesModule.subscriptionFields,
    ...TokenImageModule.subscriptionsFields,
    ...MapModule.subscriptionFields,
  ],
});

const Mutation = t.mutationType({
  fields: () => [
    ...UserModule.mutationFields,
    ...DiceRollerChatModule.mutationFields,
    ...NotesModule.mutationFields,
    ...TokenImageModule.mutationFields,
    ...MapModule.mutationFields,
    ...CompendiumModule.mutationFields,
    ...TokenBagModule.mutationFields,
    ...DisplayModule.mutationFields,
  ],
});

export const schema = buildGraphQLSchema({
  query: Query,
  subscription: Subscription,
  mutation: Mutation,
  types: [...DiceRollerChatModule.objectTypesNotDirectlyExposedOnFields],
  directives: [...specifiedDirectives, GraphQLLiveDirective],
});
