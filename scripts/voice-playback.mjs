import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  for (const mode of ["waiting", "playing", "fallback"]) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await p.addInitScript((mode) => {
      sessionStorage.setItem("intro", "done");
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext(),
          dest = ctx.createMediaStreamDestination(),
          osc = ctx.createOscillator();
        osc.connect(dest);
        osc.start(ctx.currentTime + 0.6);
        osc.stop(ctx.currentTime + 2);
        window.track = dest.stream.getAudioTracks()[0];
        return dest.stream;
      };
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.startsWith("blob:")) {
          if (mode === "fallback") return Promise.reject(Error("blocked"));
          this.onplaying = () => (window.started = true);
          this.addEventListener("ended", () => (window.finished = true));
        }
        return play.call(this);
      };
      speechSynthesis.speak = (u) => {
        if (u.text.trim()) {
          window.read = [u.lang, u.text];
          setTimeout(() => u.onend?.(), 200);
        }
      };
    }, mode);
    let release;
    const gate = new Promise((r) => (release = r));
    await p.route("**/api/voice", async (route) => {
      await gate;
      const answer = "عبد العزيز مطور برمجيات.";
      const events = [
        { type: "reply", reply: { answer, language: "ar", status: "ANSWERED", links: [] }, spoken: answer },
        { type: "audio", audio: fs.readFileSync("public/audio/retry-ar.wav", "base64") },
      ];
      await route.fulfill({
        contentType: "application/x-ndjson",
        body: events.map((e) => JSON.stringify(e)).join("\n") + "\n",
      });
    });
    await p.goto("http://127.0.0.1:3193/ar", { waitUntil: "domcontentloaded" });
    await p.locator(".ak-launch").click();
    await p.getByLabel("مكالمة صوتية", { exact: true }).click();
    await p.locator('[data-phase="thinking"]').waitFor({ timeout: 12000 });
    const mute = p.locator(".ak-call-mute");
    if (mode === "waiting") await mute.click();
    release();
    if (mode === "fallback") {
      await p.waitForFunction(() => window.read);
      const [lang, text] = await p.evaluate(() => window.read);
      assert.match(lang, /^ar/);
      assert.match(text, /عبد العزيز/);
    } else {
      await p.waitForFunction(() => window.started);
      if (mode === "playing") await mute.click();
      assert.equal(await p.evaluate(() => window.track.enabled), false);
      await p.waitForFunction(() => window.finished);
      await p.locator('[data-phase="muted"]').waitFor();
      await mute.click();
      await p.locator('[data-phase="listening"]').waitFor();
    }
    console.log(mode, "pass");
    await p.close();
  }
} finally {
  await browser.close();
}
