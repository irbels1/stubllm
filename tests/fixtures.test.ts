import assert from "node:assert/strict";
import test from "node:test";

import { parseFixtures, resolveReply } from "../src/fixtures.ts";

const RAW = JSON.stringify({
  name: "edge",
  replies: [
    { match: "alpha", replies: ["first", "second"] },
    { match: "Boom", replies: ["loud"], status: 418 },
  ],
});

test("matching is case insensitive", () => {
  const fixtures = parseFixtures(RAW);
  const reply = resolveReply(fixtures, "BOOM incoming", "s");
  assert.equal(reply?.matched, "Boom");
  assert.equal(reply?.status, 418);
});

test("replies rotate across seeds", () => {
  const fixtures = parseFixtures(RAW);
  const seen = new Set<string>();
  for (let index = 0; index < 32; index += 1) {
    const reply = resolveReply(fixtures, "alpha", `seed-${index}`);
    assert.ok(reply !== null);
    seen.add(reply.text);
  }
  assert.ok(seen.size > 1);
});

test("no wildcard means no reply", () => {
  const fixtures = parseFixtures(RAW);
  assert.equal(resolveReply(fixtures, "gamma", "s"), null);
});

test("default name is used when omitted", () => {
  const fixtures = parseFixtures('{"replies":[{"match":"a","replies":["b"]}]}');
  assert.equal(fixtures.name, "stub");
});
