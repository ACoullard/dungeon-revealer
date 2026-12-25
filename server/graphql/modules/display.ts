import { t } from "../types-factory";
import * as lib from "../../display-sessions";

const GraphQLDisplayType = t.objectType<lib.DisplaySessionRecord>({
  name: "Display",
  description: "A connected table display.",
  fields: () => [
    t.field({ name: "id", type: t.NonNull(t.ID) }),
    t.field({
      name: "width",
      description: "The width of its screen in CSS pixels.",
      type: t.NonNull(t.Float),
    }),
    t.field({
      name: "height",
      description: "The height of its screen in CSS pixels.",
      type: t.NonNull(t.Float),
    }),
  ],
});

const GraphQLDisplayConnectInputType = t.inputObjectType({
  name: "DisplayConnectInput",
  fields: () => ({
    width: { type: t.NonNullInput(t.Float) },
    height: { type: t.NonNullInput(t.Float) },
  }),
});

export const queryFields = [
  t.field({
    name: "displays",
    description: "The connected table displays.",
    type: t.NonNull(t.List(t.NonNull(GraphQLDisplayType))),
    resolve: (_, __, context) => lib.getDisplays(context),
  }),
];

export const mutationFields = [
  t.field({
    name: "displayConnect",
    description:
      "Registers the connection as a table display, or updates its screen size.",
    type: t.Boolean,
    args: {
      input: t.arg(t.NonNullInput(GraphQLDisplayConnectInputType)),
    },
    resolve: async (_, { input }, context) => {
      await lib.connectDisplay(context, input);
      return null;
    },
  }),
];
