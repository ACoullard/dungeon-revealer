import { t } from "../types-factory";
import * as Relay from "./relay-spec";
import { z } from "zod";

export const IMAGE_URI = "Image" as const;

const ImageModel = z.object({
  id: z.string(),
  url: z.string(),
});

export type ImageModelType = z.infer<typeof ImageModel>;

export const isTypeOfImage = (value: unknown): value is ImageModelType =>
  ImageModel.safeParse(value).success;

export const encodeImageId = Relay.encodeId(IMAGE_URI);

export const resolveImage = (id: string): ImageModelType => ({
  id,
  url: `/images/${id}`,
});

export const GraphQLImageType = t.objectType<ImageModelType>({
  name: "Image",
  interfaces: [Relay.GraphQLNodeInterface],
  isTypeOf: isTypeOfImage,
  fields: () => [
    t.field({
      name: "id",
      type: t.NonNull(t.ID),
      resolve: ({ id }) => encodeImageId(id),
    }),
    t.field({
      name: "imageId",
      type: t.NonNull(t.ID),
      resolve: ({ id }) => id,
    }),
    t.field({
      name: "url",
      type: t.NonNull(t.String),
      resolve: (record) => record.url,
    }),
  ],
});
