import * as path from "path";

/**
 * Describes `e2e/fixtures/data`, a data directory created with dungeon-revealer 1.17.1.
 * Points are in image pixels and avoid tokens, grid lines and room outlines.
 */
export type ImagePoint = readonly [number, number];

export type FixtureMap = {
  id: string;
  title: string;
  width: number;
  height: number;
  /** Inside a room and revealed in the fog. */
  revealedPoint: ImagePoint;
  /** Inside a room and covered by fog. */
  fogPoint: ImagePoint;
};

export const mapA: FixtureMap = {
  id: "187a3ed1-2c29-419b-a79e-1d3f0fbe641e",
  title: "fixture-map-a",
  width: 1600,
  height: 1200,
  revealedPoint: [265, 265],
  fogPoint: [525, 925],
};

export const mapB: FixtureMap = {
  id: "59e838db-c4ce-435e-8318-d7ab569b142a",
  title: "fixture-map-b",
  width: 1200,
  height: 900,
  revealedPoint: [515, 615],
  fogPoint: [215, 215],
};

/** Map A is the active (shared) map. Its tokens: */
export const tokens = {
  goblin: {
    id: "a98aa9e9-e014-44fc-b530-4ff035d6cc58",
    center: [351, 411] as ImagePoint,
  },
  hidden: {
    id: "e95842f3-741b-464e-9f76-3126431cf602",
    center: [575, 411] as ImagePoint,
  },
  orc: {
    id: "a66c13e5-e3de-43e8-89a3-01fa7eee0e5d",
    center: [1024, 915] as ImagePoint,
  },
};

export const goblinLairNote = {
  id: "ccfdd140-1102-46e4-9aa4-a3dec0b9f698",
  title: "Goblin Lair",
};

const compendiumPath = (folder: string) =>
  path.join(__dirname, "..", "fixtures", "compendium", folder);

/** `compendium/test-homebrew`: 2014-rules compendium data. */
export const compendiumDataset = {
  path: compendiumPath("test-homebrew"),
  ogre: { uid: "test ogre|e2e", name: "Test Ogre", size: "L" },
};

/**
 * `compendium/test-2024`: 2024-rules compendium data. It holds its own copies
 * of the Test Ogre, reprinted as the Test Ogre Brute, and of the Test Rat,
 * which stays a legacy (2014) creature.
 */
export const compendiumDataset2024 = {
  path: compendiumPath("test-2024"),
  ogreBrute: { uid: "test ogre brute|e2e24", name: "Test Ogre Brute" },
};

export const assetPath = (fileName: string) =>
  path.join(__dirname, "..", "fixtures", "assets", fileName);

/** `assets/upload-map.png`: same image as map A, used by tests that create maps. */
export const uploadMapImage = {
  filePath: assetPath("upload-map.png"),
  width: 1600,
  height: 1200,
  /** Floor of the top left room. */
  upperRoomPoint: [265, 265] as ImagePoint,
  /** Floor of the bottom room. */
  lowerRoomPoint: [525, 925] as ImagePoint,
};
