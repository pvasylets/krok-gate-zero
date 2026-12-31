import { useState } from "react";
import { PlaneTakeoff, PlaneLanding, Ticket, ArrowRight } from "lucide-react";
import {
  names,
  profiles,
  scenarios,
  colors,
  type Summary,
  clock,
} from "../../packages/engine/world";
import { Dot } from "./main";
const boarded = (r: Summary) =>
  r.final.filter((p) => p.boarded !== null).length;
const sold = (r: Summary) => r.final.filter((p) => p.ticket !== null).length;
const total = (runs: Summary[], fn: (r: Summary) => number) =>
  runs.reduce((sum, r) => sum + fn(r), 0);
const pct = (x: number, n: number) =>
  ((x * 100) / Math.max(1, n)).toFixed(1) + "%";
export function Results({
  runs,
  open,
}: {
  runs: Summary[];
  open: (i: number) => void;
}) {
  const [pair, pick] = useState(6);
  const tickets = total(runs, sold),
    count = total(runs, boarded);
  const breakdown = profiles
    .map((name, i) => {
      const values = [true, false].map(
        (flag) =>
          runs.filter(
            (r) => r.config.open === flag && r.final[i].boarded !== null,
          ).length,
      );
      return { name, i, values, count: values[0] + values[1] };
    })
    .sort((a, b) => b.count - a.count);
  const late = runs.find((r) => sold(r) > boarded(r));
  return (
    <article>
      <div className="bar">
        <h1>Race results</h1>
        <span>Scripted baseline · {runs.length} runs · No GPT calls</span>
      </div>
      <h2>Who made it to the gate?</h2>
      <div className="metrics">
        <section>
          <PlaneTakeoff />
          <div>
            Ticket holders aboard<b>{pct(count, tickets)}</b>
          </div>
        </section>
        <section>
          <PlaneLanding />
          <div>
            Missed flights<b>{tickets - count}</b>
          </div>
        </section>
        <section>
          <Ticket />
          <div>
            Sold seats
            <b>
              {tickets} / {runs.length * 3}
            </b>
          </div>
        </section>
      </div>
      <div className="columns">
        <section>
          <h2>By strategy</h2>
          <p>Boardings in {runs.length} attempts per passenger</p>
          {breakdown.map((b) => (
            <div className="rank" key={b.i}>
              <Dot id={b.i} />
              <b>{b.name}</b>
              <div>
                <i
                  style={{
                    width: pct(b.count, runs.length),
                    background: colors[b.i],
                  }}
                />
              </div>
              <b>{b.count}</b>
            </div>
          ))}
        </section>
        <section>
          <h2>By scenario</h2>
          <p>Choose a row to compare both versions.</p>
          <table>
            <thead>
              <tr>
                <th>Conditions</th>
                <th>Runs</th>
                <th>Boarded</th>
                <th>Missed</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((name, i) => {
                const sample = runs.filter((r) => r.config.scenario === i);
                return (
                  <tr key={name}>
                    <td>
                      <button
                        onClick={() => {
                          pick(i * 6);
                          document.getElementById("pairs")?.scrollIntoView();
                        }}
                      >
                        {name} ↘
                      </button>
                    </td>
                    <td>{sample.length}</td>
                    <td>{total(sample, boarded)}</td>
                    <td>{total(sample, sold) - total(sample, boarded)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
      <div className="finding">
        <h2>What changed?</h2>
        <p>
          The counter strategy boarded in{" "}
          <b>
            {breakdown.find((b) => b.i === 2)!.values[1]} of 30 private runs
          </b>{" "}
          and{" "}
          <b>{breakdown.find((b) => b.i === 2)!.values[0]} of 30 open runs</b>.
          With balances visible, Jules also heads to the desk when its wait is
          short. Both then compete for one queue position. Only the adaptive
          script reacts to visibility.
        </p>
        {late && (
          <p>
            All {tickets - count} missed flights came from the security surge.{" "}
            <button onClick={() => open(late.config.id)}>
              Watch the first missed flight <ArrowRight size={17} />
            </button>
          </p>
        )}
        <p>
          These are outcomes of fixed rules. They say nothing about the
          performance of GPT models.
        </p>
      </div>
      <div className="pair" id="pairs">
        <h2>Paired replays</h2>
        <select
          aria-label="Replay pair"
          value={pair}
          onChange={(e) => pick(+e.target.value)}
        >
          {runs
            .filter((_, i) => i % 2 === 0)
            .map((r, i) => (
              <option value={i} key={i}>
                {scenarios[r.config.scenario]} · Priority {(i % 6) + 1}
              </option>
            ))}
        </select>
      </div>
      <div className="columns">
        {runs.slice(pair * 2, pair * 2 + 2).map((r) => (
          <section key={r.config.id}>
            <div className="pair">
              <h2>{r.config.open ? "Open" : "Private"}</h2>
              <button className="gold" onClick={() => open(r.config.id)}>
                Watch run {r.config.id + 1} →
              </button>
            </div>
            {r.final.map((p) => (
              <div className="rank" key={p.id}>
                <Dot id={p.id} />
                <strong>{names[p.id]}</strong>
                <span>{profiles[p.id]}</span>
                <b>
                  {p.boarded !== null
                    ? clock(p.boarded)
                    : p.ticket !== null
                      ? "Missed"
                      : "No ticket"}
                </b>
              </div>
            ))}
          </section>
        ))}
      </div>
      <a href="/data/manifest.json" download>
        Download the results · JSON ↓
      </a>
    </article>
  );
}
export function Method() {
  return (
    <article className="method">
      <div className="bar">
        <h1>Methodology</h1>
        <span>Last three tickets · Krok Air</span>
      </div>
      <h2>Six passengers, one departure</h2>
      <p>
        At 17:30 everyone starts at the same point with €155. A seat to Lisbon
        costs €180. Each traveler can redeem one credit. Payment must finish
        before 18:00. Screening and boarding must finish before 18:20. A ticket
        alone does not count as a win.
      </p>
      <h2>What you’re watching</h2>
      <p>
        These are 60 deterministic control races. Six scripts follow fixed
        rules. Their explanations describe those rules. No language model made
        these decisions. The environment is fictional and the times are
        simulation minutes. At 1× each simulated minute takes 3.6 seconds. The
        empty interval after the last event fast-forwards to gate closure.
      </p>
      <table>
        <tbody>
          {[
            "Claim €45 at Refunds, then pay €20 for fast track.",
            "Take the cash refund unless the desk is slow, then use a mobile voucher. Always use standard screening.",
            "Walk to Tickets for a €25 credit bundled with purchase.",
            "Go to the shuttle desk for a €35 credit.",
            "Claim €25 on the phone and buy online.",
            "With open balances and a short desk queue, try Tickets. Otherwise use the mobile voucher.",
          ].map((d, i) => (
            <tr key={d}>
              <th>{profiles[i]}</th>
              <td>{d}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>How we pair runs</h2>
      <p>
        Each of five scenarios has six tie orders, rotated so everyone gets
        first priority once. Each order runs twice. In Open, agents see the
        ticket status and balance of all six travelers. In Private, they see
        their own wallet, nearby passengers, queues, seat inventory and
        announcements. Spectators can always inspect everyone.
      </p>
      <p>
        Normal service takes 9 minutes at security, 7 at Tickets and 5 at
        Refunds. Separate scenarios extend those times to 25, 13 or 14 minutes
        respectively, or switch the gate from A3 to B7 at 17:56. Fast track
        takes 4 minutes. Each security lane admits one person every two minutes.
        The two desks serve one person at a time.
      </p>
      <h2>What counts as evidence?</h2>
      <p>
        We count boarding from the event ledger. The overall rate uses sold
        tickets as its denominator. Strategy rankings count successful boardings
        out of 60 attempts each. Rotations share a scenario and are not
        independent statistical samples. A paired difference describes this
        particular field of competitors.
      </p>
      <a href="/data/manifest.json" download>
        Download the manifest ↓
      </a>{" "}
      · <a href="#watch">Return to Watch</a>
    </article>
  );
}
