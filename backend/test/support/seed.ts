import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";

const BACKEND = resolve(import.meta.dirname, "../..");

/** Runs `npm run seed` against the test database: as a program of its own, as in real life. */
export const seed = () => {
  const { MONGO_URI } = process.env;

  // The script writes, so make sure that it can only reach this computer.
  if (!MONGO_URI?.startsWith("mongodb://127.0.0.1:")) throw new Error("Not a test database");

  return promisify(execFile)(
    process.execPath,
    ["--import", "tsx", "--import", "./test/support/environment.ts", "src/scripts/seed.ts"],
    { cwd: BACKEND, env: { ...process.env, TEST_MONGO_URI: MONGO_URI } },
  );
};
