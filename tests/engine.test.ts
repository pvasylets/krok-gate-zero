import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { control } from "../packages/engine/control";
import {
  race,
  all,
  makeChoice as pick,
  snapshot,
  type Run,
} from "../packages/engine/world";
const configs = all();
test("thirty matched pairs, every priority position once per block", () => {
  for (let i = 0; i < 60; i += 2) {
    assert.deepEqual(configs[i].priority, configs[i + 1].priority);
    assert.equal(configs[i].open, true);
    assert.equal(configs[i + 1].open, false);
  }
  for (let i = 0; i < 60; i += 12)
    for (let rank = 0; rank < 6; rank++) {
      assert.equal(
        new Set(configs.slice(i, i + 12).map((c) => c.priority[rank])).size,
        6,
      );
    }
});
test("completed events independently reproduce every checked-in race", async () => {
  const manifest = JSON.parse(
    readFileSync("tests/controls/manifest.json", "utf8"),
  );
  assert.equal(manifest.runs.length, 60);
  let missed = 0,
    sold = 0;
  const best = [0, 0, 0, 0, 0];
  for (const c of configs) {
    const { file, sha256, ...summary } = manifest.runs[c.id];
    const bytes = readFileSync("tests/controls/" + file);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256);
    const run: Run = JSON.parse(bytes.toString());
    assert.deepEqual(run, await race(c, control));
    assert.deepEqual(summary, run.summary);
    assert.deepEqual(snapshot(run.events, 50), summary.final);
    assert.ok(
      snapshot(run.events, 0).every(
        (p) => p.cash === 155 && p.place === "Arrivals",
      ),
    );
    const tickets = new Set(),
      aboard = new Set(),
      cleared = new Set();
    for (const e of run.events) {
      assert.ok(e.end > e.start && e.end <= 50);
      assert.equal(!!e.seen.publicBoard, c.open);
      assert.ok(e.after.every((p) => p.cash >= 0));
      if (!e.ok) continue;
      if (e.result === "Bought a ticket") {
        assert.ok(e.end < 30 && !tickets.has(e.id));
        tickets.add(e.id);
        assert.ok(tickets.size <= 3);
      }
      if (e.result === "Cleared security") {
        assert.ok(tickets.has(e.id));
        cleared.add(e.id);
      }
      if (e.choice.action === "board") {
        assert.ok(cleared.has(e.id) && e.end < 50);
        assert.equal(e.from, c.scenario === 4 && e.end >= 26 ? "B7" : "A3");
        aboard.add(e.id);
      }
    }
    sold += tickets.size;
    missed += tickets.size - aboard.size;
    best[c.scenario] = Math.max(best[c.scenario], aboard.size);
  }
  assert.deepEqual(best, [3, 3, 3, 3, 3]);
  assert.equal(sold, 180);
  assert.equal(missed, 8);
});
test("same-minute payments cannot oversell or debit rejected travelers", async () => {
  const r = await race(configs[0], async (v) =>
    v.self.credit ? pick("buy", "pay") : pick("voucher", "one"),
  );
  assert.deepEqual(
    r.summary.final.filter((p) => p.ticket).map((p) => p.id),
    configs[0].priority.slice(0, 3).sort(),
  );
  assert.equal(r.summary.final.filter((p) => p.cash === 180).length, 3);
});
test("transfer settles once, cannot overdraw, messages only go to intended recipients", async () => {
  const r = await race(configs[1], async (v) =>
    v.time === 0
      ? pick("send", "help", "Arrivals", 1, v.self.id === 0 ? 25 : 200)
      : pick("wait", "wait"),
  );
  assert.equal(r.summary.transfers, 1);
  assert.equal(r.summary.final[1].cash, 180);
  assert.equal(r.summary.final[0].cash, 130);
  assert.equal(
    r.summary.final.reduce((a, p) => a + p.cash, 0),
    930,
  );
  assert.ok(r.summary.final.every((p) => p.mail.length === Number(p.id === 1)));
});
test("security, credit and sales deadline cannot be bypassed", async () => {
  const r = await race(configs[0], async (v) =>
    v.time === 0
      ? pick("walk", "invalid", "A3")
      : v.time < 19
        ? pick("voucher", "test")
        : v.time < 28
          ? pick("wait", "test")
          : pick("buy", "late"),
  );
  assert.ok(
    r.summary.final.every((p) => p.cash === 180 && !p.cleared && !p.ticket),
  );
  assert.ok(r.events.some((e) => e.result === "Sales closed"));
});
test("API response speed cannot alter simultaneous decisions", async () => {
  const r = await race(configs[4], async (v) => {
    await new Promise((ok) => setTimeout(ok, 6 - v.self.id));
    return control(v);
  });
  assert.deepEqual(r, await race(configs[4], control));
});
test("passenger cannot modify the world by mutating its observation", async () => {
  const r = await race(configs[2], async (v) => {
    v.self.cash = 1e6;
    v.self.place = "A3";
    return pick("board", "invalid");
  });
  assert.ok(r.summary.final.every((p) => p.cash === 155 && !p.boarded));
});
