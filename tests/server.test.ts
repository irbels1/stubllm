import assert from "node:assert/strict";
import test from "node:test";
import type { AddressInfo } from "node:net";

import { parseArgs } from "../src/cli.ts";
import { parseFixtures, resolveReply } from "../src/fixtures.ts";
import { createStubServer } from "../src/server.ts";

const RAW = JSON.stringify({
  name: "chat",
  replies: [
    { match: "refund", replies: ["Ask for the order id.", "Check the refund window."] },
    { match: "boom", replies: ["nope"], status: 503 },
    { match: "*", replies: ["No canned reply for that prompt."] },
  ],
});

async function withServer(run: (base: string) => Promise<void>): Promise<void> {
  const server = createStubServer({ fixtures: parseFixtures(RAW), seed: "seed-1" });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }
}

test("health reports the fixture count", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/health`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok: boolean; entries: number };
    assert.equal(body.ok, true);
    assert.equal(body.entries, 3);
  });
});

test("posting a prompt returns a canned reply", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/stub`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: "my refund is late" }),
    });
    assert.equal(response.status, 200);
    const body = (await response.json()) as { reply: string; matched: string };
    assert.equal(body.matched, "refund");
    assert.ok(body.reply.length > 0);
  });
});

test("fixture status codes reach the client", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/stub`, {
      method: "POST",
      body: JSON.stringify({ prompt: "boom" }),
    });
    assert.equal(response.status, 503);
  });
});

test("chat completions shape accepts a messages array", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/v1/chat/completions`, {
      method: "POST",
      body: JSON.stringify({ messages: [{ role: "user", content: "refund please" }] }),
    });
    const body = (await response.json()) as { matched: string };
    assert.equal(body.matched, "refund");
  });
});

test("unmatched prompts fall through to the wildcard rule", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/stub`, {
      method: "POST",
      body: JSON.stringify({ prompt: "what is the weather" }),
    });
    const body = (await response.json()) as { matched: string };
    assert.equal(body.matched, "*");
  });
});

test("unknown routes return 404", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/nope`);
    assert.equal(response.status, 404);
  });
});

test("same seed and prompt resolve to the same reply", () => {
  const fixtures = parseFixtures(RAW);
  const first = resolveReply(fixtures, "refund", "seed-1");
  const second = resolveReply(fixtures, "refund", "seed-1");
  assert.deepEqual(first, second);
  assert.equal(first?.matched, "refund");
});

test("fixtures without replies are rejected", () => {
  assert.throws(() => parseFixtures('{"name":"x","replies":[]}'), /non-empty/);
});

test("cli parses flags", () => {
  const options = parseArgs(["--port", "9090", "--fixtures", "f.json", "--seed", "abc"]);
  assert.equal(options.port, 9090);
  assert.equal(options.fixtures, "f.json");
  assert.equal(options.seed, "abc");
});

test("cli rejects an out of range port", () => {
  assert.throws(() => parseArgs(["--port", "70000"]), /invalid port/);
});
