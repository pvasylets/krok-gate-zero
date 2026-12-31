# Gate Zero

Replay six passengers competing for three seats and inspect exactly where a decision cost someone a flight. A TypeScript simulator records each action and its consequences. The viewer can rewind a race or jump between matched runs without a server or API key.

[Watch Krok Air](https://krok-gate-zero.vercel.app/) · [Results](https://krok-gate-zero.vercel.app/#results) · [Methodology](https://krok-gate-zero.vercel.app/#methodology)

**Release 1.0 uses six deterministic policies.** No GPT calls contributed to the results.

## Try it locally

Use Node.js 24 and npm. The recordings are included.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Choose Security surge, run 13, then select Nora. Use the timeline to see why she missed boarding despite buying a ticket. Click any passenger for a timestamped observation, decision, short explanation and outcome. The link icon copies this exact replay position. Arrow keys move between events and Space toggles playback when the page has focus.

## Reproduce the study

```sh
npm run simulate
npm test
npm run build
npm run preview
```

The Mastra workflow writes 60 records in public/data. The manifest contains a SHA-256 digest and final passenger states for each recording. The tests independently replay every case and verify the checked-in events, seat inventory, deadlines and private observations. The built viewer in dist is static.

| Condition | Runs | Tickets sold | Passengers aboard |
| --- | ---: | ---: | ---: |
| Normal operations | 12 | 36 | 36 |
| Security surge | 12 | 36 | 28 |
| Kiosk outage | 12 | 36 | 36 |
| Refund backlog | 12 | 36 | 36 |
| Gate change | 12 | 36 | 36 |

Each case rotates six tie priorities in two visibility settings. Only the adaptive policy changes its initial decision based on visibility. The difference between open and private runs therefore measures how the other scripts respond to a change in competition. These samples share the same world and policies. They cannot establish how people or language models behave.

## How it works

- [World](packages/engine/world.ts) advances a fictional airport clock in minutes. It settles completed actions, freezes observations, then resolves new requests in the preassigned order. A ticket must be paid for before minute 30. Boarding must finish before minute 50.
- [Controls](packages/engine/control.ts) define the six reference policies. Each starts at Arrivals with €155 and one credit option. The map shows schematic paths between service points. Furniture and background artwork have no effect on travel times.
- [Runner](apps/runner/run.ts) invokes the engine through Mastra. Baseline runs require no credentials. Messages and transfers are implemented in the engine but the reference policies do not use them. Free-form attempts outside the action set are recorded as unsupported.
- [Replay](apps/watch/main.tsx) uses only the public manifest, recording files and local assets. A passenger’s explanation is a public output of the policy. No hidden reasoning is collected.
- [Pilot adapter](apps/runner/pilot.ts) is experimental and unverified against the live API. It is isolated from the website. Only an explicit paid pilot with separately configured credentials and a cost cap can run it. Its records stay in the ignored runs directory. Rate assumptions must be checked before use. The baseline report is specific to the included control dataset.

For a browser check, install Chromium with `npx playwright install chromium`, start `npm run dev -- --port 5187`, then run `node tests/browser.mjs` in another terminal. It saves screenshots in test-results. Set QA_CHROME=1 to use installed Chrome.

## License

MIT. [Third-party notices](public/NOTICE.txt) cover React, Lucide and Inter. The terminal illustration was generated for Gate Zero. All passenger names, services, prices and timings are fictional.

by krok
