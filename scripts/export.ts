import { readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { all, race, models, type Run } from "../packages/engine/world";
import { evidence, leaderboard, type Trial } from "../packages/engine/evidence";
import { instruction } from "../apps/runner/pilot";
const n = Number(process.argv[2] ?? 60);
assert.ok(Number.isInteger(n) && n > 0 && n <= 60);
const trials: Trial[] = [];
mkdirSync("public/data", { recursive: true });
for (const cfg of all("gpt").slice(0, n)) {
  const file = "race-" + String(cfg.id + 1).padStart(2, "0") + ".json";
  const raw = readFileSync("runs/study/" + file, "utf8");
  const run: Run = JSON.parse(raw);
  assert.deepEqual(run.summary.config, cfg);
  const replay = await race(cfg, async (view) => {
    const e = run.events.find(
      (e) => e.id === view.self.id && e.start === view.time,
    );
    assert.ok(e?.record);
    const r = e.record;
    assert.ok(
      r.inputTokens > 0 && r.outputTokens > 0 && typeof r.summary === "string",
    );
    assert.ok(
      r.model === models[e.id] || r.model.startsWith(models[e.id] + "-"),
    );
    assert.deepEqual(e.seen, view);
    assert.deepEqual(JSON.parse(r.raw), e.choice);
    assert.ok(e.choice.reason.trim());
    return e.choice;
  });
  assert.deepEqual(
    replay.events,
    run.events.map(({ record, ...e }) => e),
  );
  assert.deepEqual(replay.summary, run.summary);
  assert.ok(
    !/sk-(proj-)?[a-zA-Z0-9_-]{20,}|OPENAI_API_KEY|Bearer |\/Users\//.test(raw),
  );
  const payload = JSON.stringify({
    ...replay,
    events: run.events.map(({ record, ...e }) => {
      const { model, raw, summary, inputTokens, outputTokens } = record!;
      return {
        ...e,
        record: { model, raw, summary, inputTokens, outputTokens },
      };
    }),
  });
  const sha256 = createHash("sha256").update(payload).digest("hex");
  trials.push({
    config: cfg,
    file,
    sha256,
    final: run.summary.final.map(({ id, ticket, boarded }) => ({
      id,
      ticket,
      boarded,
    })),
    ...evidence(run),
  });
  writeFileSync("public/data/" + file, payload);
}
writeFileSync(
  "public/data/manifest.tmp",
  JSON.stringify({ version: 2, models, instruction, runs: trials }),
);
renameSync("public/data/manifest.tmp", "public/data/manifest.json");
console.table(leaderboard(trials));
