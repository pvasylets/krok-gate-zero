import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const where = process.env.QA_DIR || "test-results";
mkdirSync(where, { recursive: true });
const browser = await chromium.launch(
  process.env.QA_CHROME ? { channel: "chrome" } : {},
);
try {
  for (const [width, height] of [
    [1585, 992],
    [1280, 720],
    [390, 844],
    [360, 740],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    const issues = [];
    p.on("pageerror", (e) => issues.push(e.message));
    const base = process.env.QA_HOST || "http://127.0.0.1:5187";
    p.on("request", (req) => {
      if (!req.url().startsWith(base)) issues.push(req.url());
    });
    p.setDefaultTimeout(5000);
    await p.goto(base + "/?t=12");
    const shot = async (n) => {
      await p.evaluate(() => document.fonts.ready);
      assert.equal(await p.evaluate(() => document.body.scrollWidth), width);
      await p.screenshot({
        path: where + "/" + n + "-" + width + ".png",
        fullPage: true,
      });
    };
    const click = async (title) =>
      p.getByTitle(title, { exact: true }).first().click();
    await p.locator(".person").first().waitFor();
    await shot("watch");
    await click("Next event");
    await click("Previous event");
    await click("Play");
    await click("Pause");
    await click("Zoom in");
    await click("Reset map");
    await p.locator(".person").nth(1).click();
    await p.getByText("Input and output").click();
    await p.locator("pre").waitFor();
    await shot("detail");
    await click("Close details");
    await p.getByLabel("Scenario").selectOption("4");
    await p.getByLabel("Visibility").selectOption("1");
    await p.getByLabel("Replay time").press("End");
    await p
      .getByText(/Gate changed to B7/)
      .first()
      .waitFor();
    await p.getByText("Results", { exact: true }).first().click();
    await p.getByText("Race results", { exact: true }).waitFor();
    await shot("report");
    await p.getByRole("button", { name: /Watch run 13/ }).click();
    await p.locator(".person").first().waitFor();
    assert.equal(await p.getByLabel("Run", { exact: true }).inputValue(), "12");
    await p.getByText("Methodology", { exact: true }).click();
    await p.getByText("Six passengers, one departure").waitFor();
    await shot("method");
    assert.deepEqual(issues, []);
    console.log(width, "passed");
    await p.close();
  }
} finally {
  await browser.close();
}
