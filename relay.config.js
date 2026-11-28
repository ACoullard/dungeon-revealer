"use strict";

module.exports = {
  src: "./src",
  schema: "./type-definitions.graphql",
  language: "typescript",
  eagerEsModules: true,
  excludes: ["**/node_modules/**", "**/__mocks__/**", "**/__generated__/**"],
};
