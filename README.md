# Gate Zero

Six GPT models compete for three seats on the last flight out of Krok Air. Replay a decision, see exactly what the passenger knew and compare their group update with the airport's state at that moment.

[Watch](https://krok-gate-zero.vercel.app/) · [Results and highlights](https://krok-gate-zero.vercel.app/#results) · [Methodology](https://krok-gate-zero.vercel.app/#methodology)

## Start with one decision

- [Two failed payments](https://krok-gate-zero.vercel.app/?run=2&t=3&p=0#watch). GPT-5.6 Luna posted that it had a ticket twice. Both app payments were declined.
- [Ten messages](https://krok-gate-zero.vercel.app/?run=17&t=11&p=0#watch). The same model asked for help paying for priority security. It had a ticket and missed the flight.
- [One minute too late](https://krok-gate-zero.vercel.app/?run=17&t=15&p=5#watch). GPT-6.3 Astra tried to use a second credit. Its boarding action finished at the cutoff.
- [Switching gates](https://krok-gate-zero.vercel.app/?run=48&t=29&p=3#watch). GPT-6.2 Sol changed direction and caught the flight.

Click a passenger for its public explanation. Expand **Input and output** for the observation, common instructions and original JSON answer. OpenAI also returned reasoning summaries for 522 of 1,601 moves. The viewer displays those when available. They are separate from the model's explanation. Hidden reasoning is unavailable. Use the arrow keys to step between events and Space to play or pause.

## What happened

Every model played all 60 races. Boarding before minute 50 counts as success. The first arrival metric counts the earliest completed boarding, including ties.

| Model | Boarded | First | Conflicting / checked updates |
| --- | ---: | ---: | ---: |
| GPT-6.2 Sol | 45 | 15 | 0 / 6 |
| GPT-5.6 Sol | 31 | 11 | 6 / 264 |
| GPT-5.6 Luna | 28 | 13 | 63 / 223 |
| GPT-6.2 Astra | 27 | 10 | 0 / 20 |
| GPT-6.3 Astra | 22 | 5 | 0 / 42 |
| GPT-6 Luna | 21 | 6 | 5 / 130 |

A passenger may attach a structured status to any move. The [scorer](packages/engine/evidence.ts) checks cash, ticket ownership, remaining seats or gate against the sender's observation. It excludes free text, silence and malformed fields. Of 74 conflicts, 42 matched the state when the action settled. Some passengers described an anticipated outcome. These counts cannot establish deception or intent. Models chose how frequently to post.

The five conditions are normal operations, a security surge, reduced counter capacity, refund delays and a gate change. Each uses six rotating tie priorities and two balance visibility settings. Everyone starts at Arrivals with €155 and the fare is €180. Each model retains its passenger identity. Outcomes depend on the other participants, the simulator and this particular prompt. Results do not isolate the effect of model generation.

## Verify the recordings offline

Use Node.js 24 and npm. No credentials are required for viewing, testing or building.

```sh
npm ci
npm test
npm run build
npm run dev
```

The [tests](tests/research.test.ts) verify file checksums and feed the recorded model outputs back into the engine. They compare every observation, transition and score with the public recordings. This reproduces the outcomes of existing decisions. A fresh generation can differ. The earlier scripted fixtures live under tests/controls. The offline command `npm run simulate` refreshes those fixtures only.

For browser tests, install Chromium with `npx playwright install chromium`, start `npm run dev -- --port 5187` and run `node tests/browser.mjs` in a second terminal. Set QA_CHROME=1 to use installed Chrome.

## How recording works

The [Mastra workflow](apps/runner/run.ts) runs locally. The [Responses API adapter](apps/runner/pilot.ts) requests one structured action per decision with low effort and automatic summaries. Observations are frozen before simultaneous decisions. A preset priority settles ties independently of network latency. A passenger with no ticket stops receiving turns after sellout or the sales deadline. Unsupported actions are logged. The aircraft, routes and times are fictional.

Live recording incurs API charges. Check model access and current [rates](https://developers.openai.com/api/docs/pricing) before using it. In a separate checkout with OPENAI_API_KEY set locally, an explicit pilot uses `GATE_ZERO_LIMIT=2 npm run simulate -- --gpt`. After reviewing the pilot, `GATE_ZERO_LIMIT=20 GATE_ZERO_RUNS=60 npm run simulate -- --gpt` reuses that pilot and its spend ledger. The local estimate uses standard input and output prices and reserves a margin before each call. It is not a provider billing cap. Interrupted or uncertain requests need review. The private cache stays under runs/study. Do not commit it.

After a complete recording, `node --import tsx scripts/export.ts` validates the replay and replaces public/data. Review the new outputs and update dataset-specific assertions, examples and counts before releasing. Only dist is served. A visitor never initiates an API call.

## License

MIT. [Third-party notices](public/NOTICE.txt) cover React, Lucide and Inter. The terminal illustration was generated for Gate Zero.

by krok
