import test from "node:test";
import assert from "node:assert/strict";
import { handler } from "../../lib/assistant/http.mjs";
import { contextualTurns } from "../../lib/assistant/audit.mjs";
const req = (value, headers = {}) =>
  new Request("https://example.org/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof value === "string" ? value : JSON.stringify(value),
  });
const good = { message: "Who is Abdulaziz?" };
const ok = {
  public: { answer: "Hello", language: "en", status: "GREETING", links: [], raw: "hidden" },
  internal: { secret: true },
};
test("rejects untrusted payloads before any paid operation", async () => {
  let calls = 0;
  const post = handler(() => {
    calls++;
    return ok;
  });
  for (const data of [
    "{",
    null,
    [],
    {},
    { message: " " },
    { message: "a".repeat(1001) },
    { ...good, model: "x" },
    { ...good, evidence: [] },
    { ...good, history: Array(9).fill({ role: "user", content: "a" }) },
    ...["system", "assistant", "tool"].map((role) => ({ ...good, history: [{ role, content: "a" }] })),
  ]) {
    assert.equal((await post(req(data))).status, 400);
  }
  for (const [headers, status] of [
    [{ origin: "https://evil.invalid" }, 403],
    [{ "content-type": "text/plain" }, 415],
    [{ "content-length": "20000" }, 413],
  ])
    assert.equal((await post(req(good, headers))).status, status);
  assert.equal((await post(req("x".repeat(17000)))).status, 413);
  assert.equal(calls, 0);
});
test("only public fields and safe links leave the server", async () => {
  const res = await handler(() => ({
    ...ok,
    public: { ...ok.public, links: [{ kind: "website", href: "javascript:alert(0)" }] },
  }))(req(good));
  assert.deepEqual(Object.keys(await res.json()).sort(), ["answer", "language", "links", "status"]);
  assert.match(res.headers.get("cache-control"), /no-store/);
});
test("concurrent duplicate, client isolation, spoofed IP, burst and daily limits", async () => {
  let release;
  const post = handler(
    () =>
      new Promise((r) => {
        release = r;
      }),
  );
  const first = post(req(good));
  await new Promise((r) => setImmediate(r));
  assert.equal((await post(req(good, { "x-forwarded-for": "8.8.8.8" }))).status, 429);
  release(ok);
  await first;
  const run = handler(() => ok, { daily: 5 });
  for (let i = 0; i < 4; i++) assert.equal((await run(req(good))).status, 200);
  assert.equal((await run(req(good))).status, 429);
  assert.equal((await run(req(good, { cookie: "ak_session=" + "a".repeat(36) }))).status, 200);
  assert.equal((await run(req(good, { cookie: "ak_session=" + "b".repeat(36) }))).status, 429);
});
test("abort and sanitized failure", async () => {
  const timer = setTimeout(() => {}, 100);
  const timed = await handler(() => new Promise(() => {}), { timeout: 5 })(req(good));
  clearTimeout(timer);
  assert.equal(timed.status, 504);
  const err = await handler(() => {
    throw Error("hidden");
  })(req(good));
  assert.equal(err.status, 503);
  assert.doesNotMatch(await err.text(), /hidden/);
});
test("pronouns retain the subject, topic changes reset it, assistant turns never count", () => {
  const turns = ["Tell me about SiteAware", "Which DB?"].map((content) => ({ role: "user", content }));
  assert.match(contextualTurns("Vector search?", turns)[0].content, /SiteAware/);
  assert.deepEqual(contextualTurns("Now Wesal?", turns), []);
  assert.deepEqual(contextualTurns("And?", [{ role: "assistant", content: "Wesal" }]), []);
});
