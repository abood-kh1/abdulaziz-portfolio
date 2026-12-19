import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spokenSummary, transcriptMatches, openSpeech, wavFromPcm, TRANSCRIPTION_KEYWORDS } from "../../lib/assistant/voice.mjs";
import { voiceHandler } from "../../lib/assistant/voice-http.mjs";

describe("spoken summary", () => {
  test("reads the opening and the names of listed items, never links or addresses", () => {
    const s = spokenSummary(
      "He has a broad technical skill set:\n\n- **Backend:** ASP.NET Core and C#.\n- **AI:** RAG and LLM integration.\n\nSee [the demo](https://example.org/demo).",
      "en",
    );
    assert.equal(s, "He has a broad technical skill set. These include Backend and AI. The details and links are on your screen.");
  });
  test("contact details are shown, not read", () => {
    const s = spokenSummary("يسعدني أوصلك لعبد العزيز. تقدر تتواصل معه عبر:\n- البريد الإلكتروني: [a@b.co](mailto:a@b.co)", "ar");
    assert.equal(s, "يسعدني أوصلك لعبد العزيز. التفاصيل والروابط على الشاشة.");
  });
  test("a short answer is read whole, without a pointer to the screen", () => {
    assert.equal(spokenSummary("Hi! Ask me about his projects.", "en"), "Hi! Ask me about his projects.");
  });
  test("adds no word that is not in the answer, apart from the fixed connectives", () => {
    const answer = "عنده تطبيقين:\n- تطبيق القبلة\n- تطبيق الأذكار";
    const s = spokenSummary(answer, "ar");
    const fixed = new Set(["من", "أبرزها", "التفاصيل", "والروابط", "على", "الشاشة", "وتطبيق"]);
    for (const w of s.replace(/[.,:،]/g, " ").split(/\s+/).filter(Boolean)) assert.ok(answer.includes(w) || fixed.has(w), w);
  });
  test("stays short", () => {
    assert.ok(spokenSummary("A sentence about his work. ".repeat(40), "en").length <= 360);
  });
});

describe("voiced audio check", () => {
  test("accepts the same text with small spelling differences", () => {
    assert.ok(transcriptMatches("عبد العزيز مطوّر أنظمة خلفية.", "عبد العزيز مطور أنظمة خلفية"));
  });
  test("rejects changed numbers, added technologies and different sentences", () => {
    assert.ok(!transcriptMatches("He built SiteAware in 2024.", "He built SiteAware in 2023."));
    assert.ok(!transcriptMatches("He built SiteAware.", "He built SiteAware with Python and Docker."));
    assert.ok(!transcriptMatches("He built SiteAware.", "I cannot help with that request today, sorry."));
    assert.ok(!transcriptMatches("He built SiteAware.", ""));
  });
});

test("project names guide the transcription", () => {
  for (const name of ["SiteAware", "NRCP", "وصال", "عبد العزيز"]) assert.ok(TRANSCRIPTION_KEYWORDS.includes(name), name);
  assert.ok(TRANSCRIPTION_KEYWORDS.length <= 60);
});

test("speech connection returns WAV audio and the voice's own transcript", async () => {
  const listeners = {};
  const sent = [];
  const ws = {
    addEventListener: (t, f) => (listeners[t] ??= []).push(f),
    removeEventListener: (t, f) => (listeners[t] = (listeners[t] ?? []).filter((x) => x !== f)),
    send: (d) => {
      sent.push(JSON.parse(d));
      const emit = (ev) => {
        for (const f of listeners.message ?? []) f({ data: JSON.stringify(ev) });
      };
      queueMicrotask(() => {
        emit({ type: "response.output_audio.delta", delta: Buffer.alloc(480).toString("base64") });
        emit({ type: "response.output_audio_transcript.done", transcript: "Hello there." });
        emit({ type: "response.done", response: { status: "completed" } });
      });
    },
    close() {},
  };
  const speech = openSpeech({ apiKey: "k", connect: () => ws });
  queueMicrotask(() => {
    for (const f of listeners.open ?? []) f();
  });
  const out = await speech.speak("Hello there.");
  assert.equal(out.transcript, "Hello there.");
  assert.equal(out.wav.subarray(0, 4).toString(), "RIFF");
  assert.equal(out.wav.length, 44 + 480);
  const r = sent[0].response;
  assert.equal(r.conversation, "none");
  assert.deepEqual(r.output_modalities, ["audio"]);
  assert.equal(r.input[0].content[0].text, "Hello there.");
});

const audioBlob = (type = "audio/webm", size = 4000) => new Blob([new Uint8Array(size)], { type });
function voiceReq(fields = {}, headers = {}) {
  const form = new FormData();
  const all = { audio: audioBlob(), locale: "en", ...fields };
  for (const [k, v] of Object.entries(all)) if (v !== undefined) v instanceof Blob ? form.append(k, v, "q") : form.append(k, v);
  return new Request("https://example.org/api/voice", { method: "POST", body: form, headers });
}
async function events(res) {
  return (await res.text())
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}
const answered = {
  public: { answer: "Wesal is a wedding hall booking platform.", status: "ANSWERED", language: "en", links: [{ kind: "website", label: "Demo", text: "x", href: "javascript:alert(1)" }] },
  internal: {},
};
function fakeVoice(transcript = (t) => t) {
  const spoken = [];
  return {
    spoken,
    speech: () => ({
      speak: async (text) => {
        spoken.push(text);
        return { wav: wavFromPcm(Buffer.alloc(96)), transcript: transcript(text) };
      },
      close() {},
    }),
  };
}

describe("POST /api/voice", () => {
  test("answers a spoken question with the checked reply and its voiced summary", async () => {
    const asked = [];
    const v = fakeVoice();
    const post = voiceHandler({
      transcribe: async () => "  What is Wesal? ",
      ask: async (q, history) => {
        asked.push([q, history]);
        return answered;
      },
      speech: v.speech,
    });
    const res = await post(voiceReq({ history: JSON.stringify([{ role: "user", content: "Hi" }]) }));
    assert.equal(res.status, 200);
    const [heard, final] = await events(res);
    assert.deepEqual(heard, { type: "heard", text: "What is Wesal?" });
    assert.deepEqual(asked, [["What is Wesal?", [{ role: "user", content: "Hi" }]]]);
    assert.equal(final.type, "final");
    assert.equal(final.reply.answer, answered.public.answer);
    assert.deepEqual(final.reply.links, [], "unsafe links are dropped as in the chat");
    assert.equal(final.spoken, "Wesal is a wedding hall booking platform.");
    assert.equal(Buffer.from(final.audio, "base64").subarray(0, 4).toString(), "RIFF");
  });

  test("audio that does not say the given text is not sent", async () => {
    const v = fakeVoice(() => "Wesal was built in 2019 with Python.");
    const post = voiceHandler({ transcribe: async () => "What is Wesal?", ask: async () => answered, speech: v.speech });
    const [, final] = await events(await post(voiceReq()));
    assert.equal(final.audio, null);
    assert.equal(final.reply.answer, answered.public.answer);
    assert.equal(v.spoken.length, 2, "one retry");
  });

  test("silence or noise is not sent to the assistant", async () => {
    let asked = 0;
    const post = voiceHandler({
      transcribe: async () => " … ",
      ask: async () => {
        asked++;
        return answered;
      },
      speech: fakeVoice().speech,
    });
    const [e] = await events(await post(voiceReq({ locale: "ar" })));
    assert.equal(e.type, "error");
    assert.equal(e.status, 422);
    assert.match(e.error, /أسمعك/);
    assert.equal(asked, 0);
  });

  test("rejects untrusted uploads before any paid operation", async () => {
    let calls = 0;
    const post = voiceHandler({
      transcribe: async () => {
        calls++;
        return "x";
      },
      ask: async () => answered,
      speech: fakeVoice().speech,
    });
    for (const fields of [
      { audio: undefined },
      { audio: audioBlob("text/html") },
      { audio: audioBlob("audio/webm", 10) },
      { locale: "fr" },
      { history: "{" },
      { history: JSON.stringify([{ role: "system", content: "x" }]) },
      { extra: "1" },
    ])
      assert.equal((await post(voiceReq(fields))).status, 400, JSON.stringify(Object.keys(fields)));
    assert.equal((await post(voiceReq({}, { "content-length": "2000000" }))).status, 413);
    // A body larger than announced is cut off while it streams in.
    let sent = 0;
    const body = new ReadableStream({
      pull(c) {
        sent += 65536;
        if (sent > 4_000_000) c.close();
        else c.enqueue(new Uint8Array(65536));
      },
    });
    const big = new Request("https://example.org/api/voice", { method: "POST", body, duplex: "half", headers: { "content-type": "multipart/form-data; boundary=x" } });
    assert.equal((await post(big)).status, 413);
    assert.ok(sent < 2_000_000, "stops reading early");
    assert.equal((await post(voiceReq({}, { origin: "https://evil.invalid" }))).status, 403);
    const json = new Request("https://example.org/api/voice", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
    assert.equal((await post(json)).status, 415);
    assert.equal(calls, 0);
  });

  test("limits each visitor to a few spoken questions a minute", async () => {
    let t = 0;
    const post = voiceHandler({ transcribe: async () => "Hi", ask: async () => answered, speech: () => null }, { now: () => t });
    const statuses = [];
    for (let i = 0; i < 10; i++, t += 3000) {
      const res = await post(voiceReq({}, { cookie: "ak_session=11111111-1111-1111-1111-111111111111" }));
      statuses.push(res.status);
      await res.text();
    }
    assert.equal(statuses.filter((s) => s === 200).length, 8);
    assert.equal(statuses.at(-1), 429);
  });
});
