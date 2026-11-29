import * as fs from "fs";
import * as path from "path";
import { parseEnv } from "util";

const localEnvPath = path.resolve(__dirname, "..", "..", ".env.local");
const localEnv = fs.existsSync(localEnvPath)
  ? parseEnv(fs.readFileSync(localEnvPath, "utf8"))
  : {};
const basePort = Number(process.env.E2E_PORT ?? localEnv.E2E_PORT ?? 3100);

/** No passwords configured: every visitor is DM and player. */
export const OPEN_SERVER_URL = `http://127.0.0.1:${basePort}`;

export const PROTECTED_SERVER_URL = `http://127.0.0.1:${basePort + 1}`;
export const DM_PASSWORD = "dm-secret";
export const PC_PASSWORD = "pc-secret";
