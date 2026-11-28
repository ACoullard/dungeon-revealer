/**
 * Starts the backend for e2e tests on a fresh copy of the fixture data directory.
 * The frontend is served from the prebuilt `build/` directory (see `npm run test:e2e`).
 */
import * as fs from "fs-extra";
import * as os from "os";
import * as path from "path";

const repoRoot = path.resolve(__dirname, "..");

if (!fs.existsSync(path.join(repoRoot, "build", "index.html"))) {
  console.error(
    "Missing build/index.html. Run `npm run build:frontend` first.",
  );
  process.exit(1);
}

// Playwright force-kills web servers on Windows, so exit handlers never run.
// Remove data directories left behind by earlier runs instead.
const dataRoot = path.join(os.tmpdir(), "dungeon-revealer-e2e");
const STALE_AFTER_MS = 60 * 60 * 1000;
fs.mkdirSync(dataRoot, { recursive: true });
for (const entry of fs.readdirSync(dataRoot)) {
  const entryPath = path.join(dataRoot, entry);
  if (Date.now() - fs.statSync(entryPath).mtimeMs > STALE_AFTER_MS) {
    fs.removeSync(entryPath);
  }
}

const dataDirectory = fs.mkdtempSync(path.join(dataRoot, "data-"));
fs.copySync(path.join(__dirname, "fixtures", "data"), dataDirectory);
process.env.DATA_DIRECTORY = dataDirectory;

// The server reads its configuration from the environment when it is loaded.
void import("../server/index");
