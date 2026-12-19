// Compound questions: splitting, per-part retrieval, and answering every part (mocked model, real index, lexical mode).
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { mergeEvidence, splitQuestion } from "../../lib/assistant/compound.mjs";
import { answerQuestion } from "../../lib/assistant/answer.mjs";
import { buildMessages } from "../../lib/assistant/prompt.mjs";
import { loadIndex } from "../../lib/assistant/index-store.mjs";
import { spokenSummary } from "../../lib/assistant/voice.mjs";

const index = loadIndex(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "lib", "assistant", "index.json"));

describe("splitting a message into its questions", () => {
  for (const [q, parts] of [
    ["احكيلي عن عبد العزيز واحكيلي عن شغله بالAI", ["احكيلي عن عبد العزيز", "احكيلي عن شغله بالAI"]],
    ["شو خبراته العملية وكيف بقدر أتواصل معه؟", ["شو خبراته العملية", "كيف بقدر أتواصل معه؟"]],
    ["احكيلي عن وصال؟ وشو دوره فيها؟", ["احكيلي عن وصال؟", "شو دوره فيها؟"]],
    ["What is Wesal and what is SiteAware?", ["What is Wesal", "what is SiteAware?"]],
    ["Who is he, and how can I contact him?", ["Who is he", "how can I contact him?"]],
  ])
    test(q, () => assert.deepEqual(splitQuestion(q), parts));
  for (const q of ["Tell me about his education and his skills", "شو مهاراته وخبراته", "احكيلي عن مشاريعه", "Does he know C# and .NET?"])
    test(`one question: ${q}`, () => assert.deepEqual(splitQuestion(q), [q]));
  test("at most three parts, and repeated parts count once", () => {
    assert.equal(splitQuestion("What is Wesal? What is NRCP? What is SiteAware? What is Doctor Solution?").length, 3);
    assert.deepEqual(splitQuestion("What is Wesal? What is Wesal?"), ["What is Wesal?"]);
  });
});

test("merged evidence keeps the best blocks of every part", () => {
  const a = [{ chunkId: "a1" }, { chunkId: "a2" }, { chunkId: "a3" }];
  const b = [{ chunkId: "b1" }, { chunkId: "a1" }, { chunkId: "b2" }];
  assert.deepEqual(mergeEvidence([a, b], 4).map((e) => e.chunkId), ["a1", "b1", "a2", "a3"]);
});

function mockGen(reply) {
  const calls = [];
  const gen = async (req) => {
    calls.push(req);
    return { output: reply(req), model: "mock", usage: { inputTokens: 10, cachedInputTokens: 0, outputTokens: 10, reasoningTokens: 0 } };
  };
  gen.calls = calls;
  return gen;
}
const labels = (req) => [...req.messages[1].content.matchAll(/label="(E\d+)"/g)].map((m) => m[1]);
const sources = (req) => [...req.messages[1].content.matchAll(/source="([^"]+)"/g)].map((m) => m[1]);

describe("answering every part", () => {
  test("each part brings its own evidence and the model is told to answer both", async () => {
    const gen = mockGen((req) => ({ status: "ANSWERED", answer: "**Wesal:** a booking platform.\n\n**SiteAware:** a graduation project.", claims: [], unavailable: [], include_contact: false }));
    const r = await answerQuestion({ message: "What is Wesal and what is SiteAware?", index, generate: gen, retrievalConfig: { mode: "lexical" } });
    const req = gen.calls.at(-1);
    const src = sources(req).join(" | ");
    assert.match(src, /Wesal/);
    assert.match(src, /SiteAware/);
    assert.match(req.messages[1].content, /THE MESSAGE ASKS 2 THINGS/);
    assert.deepEqual(r.internal.parts.questions, ["What is Wesal", "what is SiteAware?"]);
  });

  test("a contact part no longer hides the other question; contact links come after the answer", async () => {
    const gen = mockGen((req) => ({ status: "ANSWERED", answer: "لدى عبد العزيز خبرة في تطوير الأنظمة الخلفية.", claims: [{ text: "لدى عبد العزيز خبرة في تطوير الأنظمة الخلفية", evidence: labels(req) }], unavailable: [], include_contact: false }));
    const r = await answerQuestion({ message: "شو خبراته العملية وكيف بقدر أتواصل معه؟", index, generate: gen, retrievalConfig: { mode: "lexical" } });
    assert.equal(gen.calls.length, 1, "the experience part reaches the model");
    assert.match(gen.calls[0].messages[1].content, /verified contact links are added/);
    assert.equal(r.public.status, "ANSWERED");
    assert.match(r.public.answer, /^لدى عبد العزيز خبرة/);
    assert.ok(r.public.links.some((l) => l.kind === "email"), "contact links added");
  });

  test("a message that only asks for contact details still gets the contact card without a model call", async () => {
    const gen = mockGen(() => assert.fail("no model call"));
    const r = await answerQuestion({ message: "كيف بقدر أتواصل معه؟", index, generate: gen, retrievalConfig: { mode: "lexical" } });
    assert.equal(r.public.status, "CONTACT_REQUEST");
  });

  test("the prompt lists the parts in order", () => {
    const [, user] = buildMessages({ message: "a and b", language: "en", evidence: [], hints: { parts: ["What is Wesal", "what is NRCP"] } });
    assert.match(user.content, /1\. <<<What is Wesal>>>\n2\. <<<what is NRCP>>>/);
  });
});

test("a spoken answer to two questions reads the opening of each part", () => {
  const s = spokenSummary(
    "**About Abdulaziz:** He is a Backend Developer & AI Engineer from Gaza. He works with C# and .NET.\n\n**His AI work:** He builds RAG assistants. Examples include SiteAware and Wesal, among others listed in his portfolio with details.",
    "en",
  );
  assert.match(s, /About Abdulaziz: He is a Backend Developer/);
  assert.match(s, /His AI work: He builds RAG assistants\./);
});
