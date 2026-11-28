import { printSchema } from "graphql";
import { schema } from "../server/graphql";
import * as fs from "fs";
import * as path from "path";
import * as prettier from "prettier";

const filePath = path.join(__dirname, "..", "type-definitions.graphql");

const main = async () => {
  const contents = await prettier.format(
    "### THIS FILE IS AUTO GENERATED\n\n" + printSchema(schema),
    { filepath: filePath },
  );
  fs.writeFileSync(filePath, contents, "utf-8");
};

void main();
