// Project links added to answers: trusted sources, card anchors that exist, and when answers carry them.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { answerQuestion } from "../../lib/assistant/answer.mjs";
import { handler } from "../../lib/assistant/http.mjs";
import { loadIndex } from "../../lib/assistant/index-store.mjs";
import { PROJECT_LINKS, isProjectLink, projectLinks } from "../../lib/assistant/project-links.mjs";
import { ENTITIES } from "../../lib/assistant/terminology.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const index = loadIndex(join(ROOT, "lib", "assistant", "index.json"));
const content = readFileSync(join(ROOT, "data", "content.ts"), "utf8");
const kbDir = join(ROOT, "knowledge", "knowledge-base");
const knowledge = readdirSync(kbDir).map((f) => readFileSync(join(kbDir, f), "utf8")).join("\n");

describe("trusted project links", () => {
  test("every entry is a known entity and every anchor is a card on the page", () => {
    const entityIds = new Set(ENTITIES.map((e) => e.id));
    const cardIds = new Set([...content.matchAll(/^\s{4}id: "([a-z0-9-]+)",$/gm)].map((m) => `project-${m[1]}`));
    assert.ok(cardIds.size >= 8);
    for (const [id, p] of Object.entries(PROJECT_LINKS)) {
      assert.ok(entityIds.has(id), id);
      if (p.anchor !== "more-projects") assert.ok(cardIds.has(p.anchor), p.anchor);
    }
    assert.match(readFileSync(join(ROOT, "components", "Projects.tsx"), "utf8"), /id="more-projects"/);
  });
  test("public URLs are the owner's published ones (on a card or in the knowledge base)", () => {
    for (const p of Object.values(PROJECT_LINKS))
      for (const url of [p.demo, p.source].filter(Boolean)) assert.ok(content.includes(`"${url}"`) || knowledge.includes(url), url);
  });
  test("one project gets its card and public link; none or several get nothing", () => {
    const wesal = projectLinks(["wesal"], "ar");
    assert.deepEqual(wesal.map((l) => [l.kind, l.href]), [["portfolio", "#project-wesal"], ["website", "https://wesal-platform-alpha.vercel.app/"]]);
    assert.equal(wesal[0].text, "وصال");
    assert.deepEqual(projectLinks(["prompt-architect"]).map((l) => l.kind), ["portfolio", "github"]);
    assert.deepEqual(projectLinks(["siteaware"]).map((l) => l.href), ["#project-siteaware"]);
    assert.deepEqual(projectLinks(["wesal", "mabrouk"]).length, 2, "Mabrouk lives in Wesal: still one project");
    assert.deepEqual(projectLinks(["wesal", "siteaware"]), []);
    assert.deepEqual(projectLinks(["bim-home"]), []);
    assert.deepEqual(projectLinks([]), []);
  });
  test("only links built here pass as project links", () => {
    for (const l of projectLinks(["doctor-solution"])) assert.ok(isProjectLink(l));
    assert.ok(!isProjectLink({ kind: "portfolio", href: "javascript:alert(1)" }));
    assert.ok(!isProjectLink({ kind: "portfolio", href: "https://evil.invalid/#project-x" }));
    assert.ok(!isProjectLink({ kind: "website", href: "https://evil.invalid/" }));
  });
});

const good = (req) => {
  const label = req.messages[1].content.match(/label="(E\d+)"/)[1];
  return { status: "ANSWERED", answer: "It is a documented project.", claims: [{ text: "It is a documented project.", evidence: [label] }], unavailable: [], include_contact: false };
};
const gen = (reply) => async (req) => ({ output: reply(req), model: "mock", usage: { inputTokens: 1, cachedInputTokens: 0, outputTokens: 1, reasoningTokens: 0 } });
const ask = (message, reply = good) => answerQuestion({ message, index, generate: gen(reply), retrievalConfig: { mode: "lexical" } });

describe("answers about a project", () => {
  test("an answered question about one project ends with its links, first", async () => {
    const r = await ask("What is Doctor Solution?");
    assert.equal(r.public.status, "ANSWERED");
    assert.deepEqual(r.public.links.map((l) => l.href), ["#project-dr-solution", "https://dr-solution.onrender.com/"]);
  });
  test("no project links when nothing was answered", async () => {
    const r = await ask("What is Doctor Solution?", () => ({ status: "INSUFFICIENT_EVIDENCE", answer: "That is not documented.", claims: [], unavailable: ["x"], include_contact: false }));
    assert.ok(!r.public.links.some((l) => l.kind === "portfolio"));
  });
  test("the HTTP layer passes project links to the browser", async () => {
    const links = projectLinks(["nrcp"]);
    const post = handler(async () => ({ public: { answer: "NRCP.", status: "ANSWERED", language: "en", links }, internal: {} }));
    const res = await post(new Request("http://localhost/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "What is NRCP?" }) }));
    assert.deepEqual((await res.json()).links.map((l) => l.href), links.map((l) => l.href));
  });
});
