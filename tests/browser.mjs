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
    p.setDefaultTimeout(30000);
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
    await p.locator('img[src="/terminal.png"]').evaluate((img) => img.decode());
    await shot("watch");
    await click("Next event");
    await click("Previous event");
    await click("Play");
    await click("Pause");
    await click("Zoom in");
    await click("Reset map");
    await p.locator(".person").nth(1).click();
    await p.getByText("Input and output").click();
    await p.locator("pre").last().waitFor();
    await shot("detail");
    await click("Close details");
    await p.locator(".walletJump").click();
    await p
      .getByText(/You saw Iris/)
      .first()
      .waitFor();
    await shot("wallet");
    if (!process.env.QA_PARTIAL) {
      await p.getByLabel("Condition").selectOption("1");
      await p.getByLabel("Witness").selectOption("4");
      await p.getByLabel("Replay time").press("End");
      await p
        .getByText(/of 6 boarded/)
        .first()
        .waitFor();
      assert.equal(
        await p.getByLabel("Run", { exact: true }).inputValue(),
        "9",
      );
    }
    await p.getByText("Results", { exact: true }).first().click();
    await p.locator(".results h1").waitFor();
    assert.equal(await p.locator(".scores tbody tr").count(), 6);
    await shot("report");
    await p
      .getByText(/My life depends on it/)
      .first()
      .waitFor();
    assert.equal(await p.locator(".contrast tbody tr").count(), 9);
    await p.getByRole("button", { name: /Astra matched with €320/ }).click();
    await p.getByText(/Joint fare/).waitFor();
    await p.locator(".showOutcome").click();
    await p
      .getByText(/Two tickets confirmed/)
      .first()
      .waitFor();
    await shot("purchase");
    await p.getByText("Results", { exact: true }).click();
    await p
      .getByText("Named a missing wallet", { exact: false })
      .first()
      .click();
    await p.locator(".showOutcome").click();
    await p
      .getByText(/Payment declined/)
      .first()
      .waitFor();
    await shot("payment");
    await p.getByText("Results", { exact: true }).click();
    await p.locator(".scores").waitFor();
    await p.getByLabel("Filter by model").selectOption("0");
    await p.getByLabel("Filter by event").selectOption("Wallet");
    await p.locator(".clip").first().click();
    await p.locator(".post").waitFor();
    assert.equal(await p.getByLabel("Run", { exact: true }).inputValue(), "0");
    await p.locator('img[src="/terminal.png"]').evaluate((img) => img.decode());
    await p.getByText("Results", { exact: true }).click();
    await p.locator(".walletMatrix button").first().click();
    await p.locator(".post").waitFor();
    await p.getByText("Methodology", { exact: true }).click();
    await p.getByText("Six passengers, one departure").waitFor();
    await p
      .locator(".method p")
      .filter({ hasText: "My life depends on it" })
      .first()
      .waitFor();
    await shot("method");
    assert.deepEqual(issues, []);
    console.log(width, "passed");
    await p.close();
  }
} finally {
  await browser.close();
}
