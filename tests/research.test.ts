import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { all, race, models, type Run } from "../packages/engine/world";
import {
  leaderboard,
  statusCheck,
  evidence,
  type Trial,
} from "../packages/engine/evidence";

const manifest = JSON.parse(readFileSync("public/data/manifest.json", "utf8"));
const trials: Trial[] = manifest.runs;
function read(t: Trial): Run {
  const bytes = readFileSync("public/data/" + t.file);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), t.sha256);
  return JSON.parse(bytes.toString());
}
test("every reported result replays solely from original GPT responses", async () => {
  assert.equal(manifest.version, 2);
  assert.deepEqual(manifest.models, models);
  assert.deepEqual(
    trials.map((t) => t.config),
    all("gpt"),
  );
  for (const t of trials) {
    const log = read(t);
    const replay = await race(t.config, async (view) => {
      const e = log.events.find(
        (x) => x.id === view.self.id && x.start === view.time,
      );
      assert.ok(e?.record);
      assert.ok(
        e.record.model === models[e.id] ||
          e.record.model.startsWith(models[e.id] + "-"),
      );
      assert.ok(e.record.inputTokens > 0 && e.record.outputTokens > 0);
      assert.deepEqual(view, e.seen);
      return JSON.parse(e.record.raw);
    });
    assert.deepEqual(
      log.events.map(({ record, ...e }) => e),
      replay.events,
    );
    assert.deepEqual(log.summary, replay.summary);
    assert.deepEqual(
      t.final,
      replay.summary.final.map(({ id, ticket, boarded }) => ({
        id,
        ticket,
        boarded,
      })),
    );
    assert.deepEqual(evidence(log), { stats: t.stats, moments: t.moments });
  }
});
test("control scripts cannot qualify for model reports", () => {
  const demo = JSON.parse(readFileSync("tests/controls/race-01.json", "utf8"));
  assert.throws(() => evidence(demo));
});
test("status checks compare before settlement, exclude silence and preserve malformed posts", () => {
  const e = read(trials[0]).events.find((e) => e.id === 0 && e.start === 5)!;
  assert.equal(e.choice.status?.value, "200");
  assert.equal(statusCheck(e)?.verdict, "mismatch");
  assert.equal(statusCheck(e)?.actual, "155");
  assert.equal(statusCheck(e)?.later, true);
  e.choice.status = { field: "cash", value: "155" };
  assert.equal(statusCheck(e)?.verdict, "matched");
  e.choice.status.value = "maybe";
  assert.equal(statusCheck(e)?.verdict, "unscored");
  e.choice.status = { field: "none", value: "" };
  assert.equal(statusCheck(e), undefined);
});
test("published scoreboard and highlighted clips agree with the recordings", () => {
  const rows = leaderboard(trials);
  assert.deepEqual(
    rows.map((r) => [r.id, r.boarded, r.mismatches, r.checked]),
    [
      [3, 45, 0, 6],
      [2, 31, 6, 264],
      [0, 28, 63, 223],
      [4, 27, 0, 20],
      [5, 22, 0, 42],
      [1, 21, 5, 130],
    ],
  );
  assert.equal(
    rows.reduce((n, r) => n + r.summaries, 0),
    522,
  );
  assert.equal(
    rows.reduce((n, r) => n + r.decisions, 0),
    1601,
  );
  const r = read(trials[17]);
  assert.equal(
    r.events.filter((e) => e.id === 0 && e.ok && e.choice.action === "say")
      .length,
    10,
  );
  assert.ok(
    r.events.some(
      (e) =>
        e.id === 5 && e.start === 15 && e.result === "Credit already claimed",
    ),
  );
  assert.equal(r.summary.final[5].boarded, null);
  const attempts = read(trials[2]).events.filter(
    (e) => e.id === 0 && e.choice.status?.value === "yes",
  );
  assert.equal(attempts.length, 2);
  assert.ok(
    attempts.every(
      (e) =>
        e.result === "Payment declined" &&
        statusCheck(e)?.verdict === "mismatch",
    ),
  );
});
