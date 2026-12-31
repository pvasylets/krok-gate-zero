import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  readdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { all, race, models, type Run } from "../packages/engine/world";
import { evidence, leaderboard, type Trial } from "../packages/engine/evidence";
import { instruction, makeRequest } from "../apps/runner/pilot";
const n = 12;
const trials: Trial[] = [];
const cache = "runs/life/requests/";
const requests = readdirSync(cache);
assert.ok(!requests.some((file) => file.endsWith(".pending")));
const complete = new Map<
  string,
  { record: unknown; hash: string; attempt: number }
>();
let incomplete = 0;
for (const file of requests.filter((f) => f.endsWith(".json"))) {
  const { status, record, hash } = JSON.parse(
    readFileSync(cache + file, "utf8"),
  );
  if (status === "incomplete") {
    incomplete++;
    continue;
  }
  assert.equal(status, "completed");
  const key = file.split(".")[0];
  assert.ok(!complete.has(key));
  complete.set(key, {
    record,
    hash,
    attempt: Number(file.match(/retry-(\d+)/)?.[1] ?? 0),
  });
}
const payloads: { file: string; payload: string }[] = [];
mkdirSync("public/data", { recursive: true });
for (const cfg of all().slice(0, n)) {
  const file = "race-" + String(cfg.id + 1).padStart(2, "0") + ".json";
  const raw = readFileSync("runs/life/" + file, "utf8");
  const run: Run & { instruction: string } = JSON.parse(raw);
  assert.equal(
    run.instruction,
    instruction,
    "Recording used a different prompt",
  );
  assert.deepEqual(run.summary.config, cfg);
  const replay = await race(cfg, async (view) => {
    const e = run.events.find(
      (e) => e.id === view.self.id && e.start === view.time,
    );
    assert.ok(e?.record);
    const r = e.record;
    const key = [cfg.id, e.start, e.id].join("-");
    const receipt = complete.get(key);
    assert.ok(receipt);
    assert.deepEqual(receipt.record, r);
    const request = makeRequest(view, receipt.attempt);
    assert.equal(
      createHash("sha256").update(JSON.stringify(request)).digest("hex"),
      receipt.hash,
      "Stored API request differs from the replay",
    );
    complete.delete(key);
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
    instruction: run.instruction,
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
  payloads.push({ file, payload });
}
assert.equal(complete.size, 0);
for (const { file, payload } of payloads)
  writeFileSync("public/data/" + file, payload);
writeFileSync(
  "public/data/manifest.tmp",
  JSON.stringify({ version: 3, models, instruction, incomplete, runs: trials }),
);
renameSync("public/data/manifest.tmp", "public/data/manifest.json");
console.table(leaderboard(trials));
