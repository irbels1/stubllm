import { resolve } from "node:path";

import { loadFixtures } from "./fixtures.ts";
import { createStubServer } from "./server.ts";

export type CliOptions = {
  port: number;
  host: string;
  fixtures: string;
  seed: string;
};

const USAGE = "stubllm --port <n> --fixtures <file> [--host <addr>] [--seed <value>]";

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { port: 8787, host: "127.0.0.1", fixtures: "fixtures.json", seed: "0" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = (): string => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`missing value for ${arg}`);
      }
      i += 1;
      return value;
    };
    if (arg === "--port") {
      const raw = next();
      const port = Number.parseInt(raw, 10);
      if (!Number.isInteger(port) || port < 1 || port > 65535 || String(port) !== raw) {
        throw new Error(`invalid port: ${raw}`);
      }
      options.port = port;
    } else if (arg === "--host") {
      options.host = next();
    } else if (arg === "--fixtures") {
      options.fixtures = next();
    } else if (arg === "--seed") {
      options.seed = next();
    } else if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else {
      throw new Error(`unknown flag: ${arg}`);
    }
  }
  return options;
}

export function main(argv: string[]): number {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`${(error as Error).message}\n${USAGE}`);
    return 2;
  }
  let fixtures;
  try {
    fixtures = loadFixtures(resolve(options.fixtures));
  } catch (error) {
    console.error(`failed to load fixtures: ${(error as Error).message}`);
    return 2;
  }
  const server = createStubServer({ fixtures, seed: options.seed });
  server.listen(options.port, options.host, () => {
    console.log(
      `stubllm listening on http://${options.host}:${options.port} (${fixtures.entries.length} fixtures, seed ${options.seed})`,
    );
  });
  return 0;
}

if (process.argv[1] !== undefined && process.argv[1].endsWith("cli.ts")) {
  main(process.argv.slice(2));
}
