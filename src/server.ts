import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

import { resolveReply } from "./fixtures.ts";
import type { LoadedFixtures } from "./fixtures.ts";

const MAX_BODY_BYTES = 64 * 1024;

export type StubOptions = {
  fixtures: LoadedFixtures;
  seed: string;
};

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function extractPrompt(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.prompt === "string" && record.prompt.length > 0) {
    return record.prompt;
  }
  if (Array.isArray(record.messages)) {
    const texts: string[] = [];
    for (const message of record.messages) {
      if (typeof message === "object" && message !== null) {
        const content = (message as Record<string, unknown>).content;
        if (typeof content === "string") {
          texts.push(content);
        }
      }
    }
    if (texts.length > 0) {
      return texts.join("\n");
    }
  }
  return null;
}

export function createStubServer(options: StubOptions): Server {
  const fixtures = options.fixtures;
  const seed = options.seed;
  return createServer(async (req, res) => {
    const url = req.url ?? "/";
    if (req.method === "GET" && url === "/health") {
      sendJson(res, 200, { ok: true, name: fixtures.name, entries: fixtures.entries.length, seed });
      return;
    }
    if (req.method === "POST" && (url === "/stub" || url === "/v1/chat/completions")) {
      let body: string;
      try {
        body = await readBody(req);
      } catch (error) {
        sendJson(res, 413, { error: (error as Error).message });
        return;
      }
      let payload: unknown;
      try {
        payload = JSON.parse(body);
      } catch {
        sendJson(res, 400, { error: "body must be json" });
        return;
      }
      const prompt = extractPrompt(payload);
      if (prompt === null) {
        sendJson(res, 400, { error: "prompt is required" });
        return;
      }
      const reply = resolveReply(fixtures, prompt, seed);
      if (reply === null) {
        sendJson(res, 404, { error: "no fixture matched", prompt });
        return;
      }
      sendJson(res, reply.status, { reply: reply.text, matched: reply.matched });
      return;
    }
    sendJson(res, 404, { error: "unknown route", method: req.method, path: url });
  });
}
