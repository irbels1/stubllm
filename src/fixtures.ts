import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export type FixtureReply = {
  match: string;
  replies: string[];
  status?: number;
};

export type LoadedFixtures = {
  name: string;
  entries: FixtureReply[];
};

export type StubReply = {
  text: string;
  status: number;
  matched: string;
};

const FALLBACK_MATCH = "*";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseFixtures(raw: string): LoadedFixtures {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new Error(`fixtures are not valid json: ${(error as Error).message}`);
  }
  if (!isRecord(data)) {
    throw new Error("fixtures must be a json object");
  }
  const name = typeof data.name === "string" && data.name.length > 0 ? data.name : "stub";
  const rawReplies = data.replies;
  if (!Array.isArray(rawReplies) || rawReplies.length === 0) {
    throw new Error("fixtures.replies must be a non-empty array");
  }
  const entries: FixtureReply[] = [];
  rawReplies.forEach((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`replies[${index}] must be an object`);
    }
    const match = item.match;
    const replies = item.replies;
    if (typeof match !== "string" || match.length === 0) {
      throw new Error(`replies[${index}].match must be a non-empty string`);
    }
    if (!Array.isArray(replies) || replies.length === 0) {
      throw new Error(`replies[${index}].replies must be a non-empty array`);
    }
    const texts = replies.map((text, replyIndex) => {
      if (typeof text !== "string" || text.length === 0) {
        throw new Error(`replies[${index}].replies[${replyIndex}] must be a non-empty string`);
      }
      return text;
    });
    let status = 200;
    if (item.status !== undefined) {
      const candidate = item.status;
      if (typeof candidate !== "number" || !Number.isInteger(candidate) || candidate < 100 || candidate > 599) {
        throw new Error(`replies[${index}].status must be an integer http status`);
      }
      status = candidate;
    }
    entries.push({ match, replies: texts, status });
  });
  return { name, entries };
}

export function loadFixtures(path: string): LoadedFixtures {
  return parseFixtures(readFileSync(path, "utf8"));
}

function digest(seed: string, prompt: string, match: string): number {
  const hash = createHash("sha256").update(`${seed}\u0000${match}\u0000${prompt}`).digest();
  return hash.readUInt32BE(0);
}

export function findEntry(fixtures: LoadedFixtures, prompt: string): FixtureReply | null {
  const lower = prompt.toLowerCase();
  let fallback: FixtureReply | null = null;
  for (const entry of fixtures.entries) {
    if (entry.match === FALLBACK_MATCH) {
      fallback = fallback ?? entry;
      continue;
    }
    if (lower.includes(entry.match.toLowerCase())) {
      return entry;
    }
  }
  return fallback;
}

export function resolveReply(fixtures: LoadedFixtures, prompt: string, seed: string): StubReply | null {
  const entry = findEntry(fixtures, prompt);
  if (entry === null) {
    return null;
  }
  const index = digest(seed, prompt, entry.match) % entry.replies.length;
  return { text: entry.replies[index], status: entry.status ?? 200, matched: entry.match };
}
