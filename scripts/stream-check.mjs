import { chromium } from "playwright";
import assert from "node:assert/strict";
if (!process.argv.includes("--live")) throw Error("Pass --live to use the provider");
const browser = await chromium.launch();
try {
  for (const [path, q] of [
    ["/ar", "احكيلي عن وصال"],
    ["/", "What is SiteAware?"],
  ]) {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.addInitScript(() => sessionStorage.setItem("intro", "done"));
    await page.goto((process.env.CHAT_TEST_DEV ? "http://localhost:3000" : "http://127.0.0.1:3188") + path, {
      timeout: 90000,
    });
    await page.locator(".ak-launch").click();
    for (let i = 0; i < 2; i++) {
      if (i) await page.locator(".ak-chat header button").first().click();
      await page.locator(".ak-compose textarea").fill(q);

      const start = Date.now();
      const [res] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith("/api/chat"), { timeout: 60000 }),
        page.locator(".ak-compose button").click({ timeout: 5000 }),
      ]);

      const streamed = res.headers()["content-type"].includes("ndjson");
      let lead = "";
      if (streamed) {
        await page.locator(".ak-opening").waitFor({ timeout: 5000 });
        lead = await page.locator(".ak-opening").innerText();
        console.log(path, "opening ms", Date.now() - start, lead);
        assert(await page.locator(".ak-thinking").isVisible());
      }
      await page.locator(".ak-thinking").waitFor({ state: "hidden", timeout: 60000 });
      const answer = await page.locator(".ak-answer").first().innerText({ timeout: 3000 });
      console.log(path, "total ms", Date.now() - start, streamed, answer.slice(0, 230));
      if ((await page.locator(".ak-retry").count()) || !streamed || answer === lead) break;
      assert(answer.startsWith(lead));
    }
    await page.close();
  }
} finally {
  await browser.close();
}
