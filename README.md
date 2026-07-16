# stubllm

Deterministic HTTP stub for LLM prompt tests. It loads a fixtures file and
answers POST requests with canned replies, picked by hashing the seed and
the prompt, so repeated runs return the same text with no network calls.

```sh
node --experimental-strip-types src/cli.ts --port 8787 --fixtures fixtures.json
```

fixtures.json maps a substring match to one or more replies:

```json
{
  "name": "chat",
  "replies": [{ "match": "refund", "replies": ["Ask for the order id."] }]
}
```

POST `{"prompt": "..."}` to `/stub` and the reply comes back with the
matched rule. A rule with `match` set to `*` handles everything else.
`/v1/chat/completions` accepts a `messages` array instead of `prompt`.

Run the tests with `npm test`.
