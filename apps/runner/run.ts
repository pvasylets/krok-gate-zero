import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { all, race, type Run } from "../../packages/engine/world";
import { control } from "../../packages/engine/control";
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const live = process.argv.includes("--gpt");
if (live && !process.argv.includes("--pilot"))
  throw Error(
    "Live requests require --pilot. Full study is disabled for this release.",
  );
const configs = all(live ? "gpt" : "baseline");
const dir = resolve(live ? "runs/pilot" : "public/data");
mkdirSync(dir, { recursive: true });
const output = z.custom<Run>(
  (val: any) => val?.version === 1 && Array.isArray(val.events),
);
const input = z.object({ id: z.number().int().min(0).max(59) });
const simulate = createStep({
  id: "run-clock",
  inputSchema: input,
  outputSchema: output,
  execute: async ({ inputData }) => {
    const choose = live ? (await import("./pilot")).createPilot(dir) : control;
    return race(configs[inputData.id], choose);
  },
});
const flow = createWorkflow({
  id: "gate-zero",
  inputSchema: input,
  outputSchema: output,
})
  .then(simulate)
  .commit();
const summaries = [];
for (const config of live ? configs.slice(0, 1) : configs) {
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
  summaries.push({
    ...data.summary,
    file,
    sha256: createHash("sha256").update(json).digest("hex"),
  });
}
writeFileSync(
  dir + "/manifest.tmp",
  JSON.stringify({ version: 1, runs: summaries }),
);
renameSync(dir + "/manifest.tmp", dir + "/manifest.json");
console.log(
  "Exported",
  summaries.length,
  "races to",
  live ? "private pilot" : "baseline",
);
