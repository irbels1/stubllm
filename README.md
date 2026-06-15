# stubllm

Deterministic HTTP stub for LLM prompt tests. Canned replies live in a
fixtures file; the server returns them over HTTP so prompt tests never
touch a real model.

```sh
node --experimental-strip-types src/cli.ts --port 8787 --fixtures fixtures.json
```
