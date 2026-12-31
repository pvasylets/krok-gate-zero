import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { all, race, type Run } from "../../packages/engine/world";
import { control } from "../../packages/engine/control";
import {
  existsSync,
  unlinkSync,
  mkdirSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const live = process.argv.includes("--gpt");
const limit = live ? Number(process.env.GATE_ZERO_RUNS ?? 1) : 60;
if (!Number.isInteger(limit) || limit < 1 || limit > 60)
  throw Error("Invalid run count");
const configs = all(live ? "gpt" : "baseline");
const dir = resolve(live ? "runs/study" : "tests/controls");
mkdirSync(dir, { recursive: true });
if (live) {
  if (limit > 1 && !existsSync(dir + "/race-01.json"))
    throw Error("Finish the pilot first");
  writeFileSync(dir + "/lock", String(process.pid), { flag: "wx" });
  process.on("exit", () => unlinkSync(dir + "/lock"));
}
const output = z.custom<Run>(
  (val: any) => val?.version === 1 && Array.isArray(val.events),
);
const input = z.object({ id: z.number().int().min(0).max(59) });
const simulate = createStep({
  id: "run-clock",
  inputSchema: input,
  outputSchema: output,
  execute: async ({ inputData }) => {
    const cfg = configs[inputData.id];
    if (!live) return race(cfg, control);
    const recorder = (await import("./pilot")).createPilot(dir, cfg);
    const result = await race(cfg, recorder.choose);
    recorder.attach(result.events);
    return result;
  },
});
const flow = createWorkflow({
  id: "gate-zero",
  inputSchema: input,
  outputSchema: output,
})
  .then(simulate)
  .commit();
async function simulateOne(config: (typeof configs)[number]) {
  const run = await flow.createRun();
  const result = await run.start({ inputData: { id: config.id } });
  if (result.status !== "success")
    throw new Error(
      "Race " + config.id + " stopped. No incomplete race will be exported.",
    );
  const data = result.result;
  const json = JSON.stringify(data);
  const file = "race-" + String(config.id + 1).padStart(2, "0") + ".json";
  writeFileSync(dir + "/" + file, json);
  return {
    ...data.summary,
    file,
    sha256: createHash("sha256").update(json).digest("hex"),
  };
}
const jobs = configs.slice(0, limit);
if (live) jobs.sort((a, b) => (a.id % 12) - (b.id % 12) || a.id - b.id);
const summaries: Awaited<ReturnType<typeof simulateOne>>[] = [];
const errors: number[] = [];
async function worker() {
  while (jobs.length) {
    const job = jobs.shift()!;
    try {
      summaries.push(await simulateOne(job));
      console.log("Finished", job.id + 1, summaries.length, "of", limit);
    } catch {
      errors.push(job.id);
      if (!live || errors.length >= 2) jobs.length = 0;
    }
  }
}
await Promise.all(Array.from({ length: live ? 12 : 1 }, worker));
if (errors.length) throw Error("Incomplete races: " + errors.join(","));
summaries.sort((a, b) => a.config.id - b.config.id);
writeFileSync(
  dir + "/manifest.tmp",
  JSON.stringify({ version: 1, runs: summaries }),
);
renameSync(dir + "/manifest.tmp", dir + "/manifest.json");
console.log(
  "Exported",
  summaries.length,
  "races to",
  live ? "private study" : "baseline",
);
