import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Plane,
  Wallet,
  Watch,
  Headphones,
  Ticket,
  Play,
  Pause,
  SkipBack,
  Maximize,
  Minimize,
  X,
  Link2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Check,
  ChevronDown,
} from "lucide-react";
import {
  names,
  models,
  colors,
  scenarios,
  clock,
  snapshot,
  label,
  type Run,
  type Event,
} from "../../packages/engine/world";
import { Airport } from "./Map";
import { Results, Method } from "./Report";
import "./style.css";
import { type Trial, modelName } from "../../packages/engine/evidence";
const query = new URLSearchParams(location.search);
const numeric = (key: string, max: number) =>
  Math.max(0, Math.min(max, Number(query.get(key)) || 0));
const runsUrl = "/data/manifest.json";
const time = (n: number) =>
  [Math.floor(n / 60), Math.floor(n % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
const pad = (n: number) => String(n).padStart(2, "0");
export function Dot({ id }: { id: number }) {
  return (
    <span className="dot" style={{ background: colors[id] }}>
      <span className="eyes" />
    </span>
  );
}
function App() {
  const side = React.useRef<HTMLElement>(null);
  const [page, setPage] = useState(location.hash || "#watch");
  const [runs, setRuns] = useState<Trial[]>([]),
    [fail, setFail] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [incomplete, setIncomplete] = useState(0);
  const [idx, choose] = useState(Math.floor(numeric("run", 11)));
  const [t, setT] = useState(numeric("t", 50));
  const [selected, select] = useState<number | null>(
    query.has("p") ? Math.floor(numeric("p", 5)) : null,
  );
  const [playing, play] = useState(false);
  const [speed, rate] = useState(1),
    [full, expand] = useState(false),
    [copied, copy] = useState(false);
  const [run, setRun] = useState<Run>();
  const cfg = runs[idx]?.config;
  const change = (n: number, minute = 0, passenger: number | null = null) => {
    inspect(undefined);
    window.scrollTo(0, 0);
    choose(n);
    setT(minute);
    play(false);
    select(passenger);
    location.hash = "watch";
  };
  const seek = (v: number) => {
    play(false);
    setT(Math.min(50, Math.max(0, v)));
  };
  const pick = (id: number) => {
    select(id === selected ? null : id);
    play(false);
  };
  const toggle = () => {
    if (t >= 50) setT(0);
    play(!playing);
  };
  useEffect(() => {
    const nav = () => {
      play(false);
      expand(false);
      window.scrollTo(0, 0);
      setPage(location.hash || "#watch");
    };
    window.addEventListener("hashchange", nav);
    fetch(runsUrl)
      .then((r) => r.json())
      .then((data) => {
        if (
          data.version !== 3 ||
          typeof data.instruction !== "string" ||
          !Array.isArray(data.runs) ||
          data.runs.some(
            (r: Trial, i: number) =>
              r.config.source !== "gpt" ||
              r.config.id !== i ||
              r.stats.length !== 6,
          ) ||
          JSON.stringify(data.models) !== JSON.stringify(models)
        )
          throw Error();
        setInstruction(data.instruction);
        setIncomplete(data.incomplete ?? 0);
        setRuns(data.runs);
        if (idx >= data.runs.length) choose(0);
      })
      .catch(() => setFail(true));
    return () => window.removeEventListener("hashchange", nav);
  }, []);
  useEffect(() => {
    if (!runs[idx]) return;
    let active = true;
    setRun(undefined);
    fetch("/data/" + runs[idx].file)
      .then(async (response) => {
        if (!response.ok) throw Error();
        const raw = await response.arrayBuffer();
        if (crypto.subtle) {
          const digest = await crypto.subtle.digest("SHA-256", raw);
          if (
            Array.from(new Uint8Array(digest), (n) =>
              n.toString(16).padStart(2, "0"),
            ).join("") !== runs[idx].sha256
          )
            throw Error("Recording checksum mismatch");
        }
        return JSON.parse(new TextDecoder().decode(raw));
      })
      .then((data) => {
        if (
          data.version !== 1 ||
          data.instruction !== instruction ||
          !data.events?.length ||
          data.summary.config.source !== "gpt" ||
          data.events.some(
            (e: Event) =>
              !e.record ||
              !(
                e.record.model === models[e.id] ||
                e.record.model.startsWith(models[e.id] + "-")
              ),
          ) ||
          data.summary?.config?.id !== idx
        )
          throw Error();
        if (active) setRun(data);
      })
      .catch(() => {
        if (active) setFail(true);
      });
    return () => {
      active = false;
    };
  }, [idx, runs, instruction]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now(),
      frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(250, now - last);
      last = now;
      setT((t) =>
        Math.min(
          50,
          t +
            ((dt * speed) / 3600) *
              (t >= (run?.events.at(-1)?.end ?? 50) ? 8 : 1),
        ),
      );
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [speed, playing, run]);
  useEffect(() => {
    if (t >= 50) play(false);
  }, [t]);
  useEffect(() => {
    if (side.current) side.current.scrollTop = 0;
  }, [selected, idx]);
  const activeRun = run?.summary.config.id === idx ? run : undefined;
  const events = activeRun?.events ?? [];
  const times = [
    ...new Set([0, ...events.flatMap((e) => [e.start, e.end]), 50]),
  ].sort((a, b) => a - b);
  const step = (dir: number) =>
    seek(
      dir === -1
        ? (times.findLast((v) => v < t - 0.001) ?? 0)
        : (times.find((v) => v > t + 0.001) ?? 50),
    );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (page !== "#watch") return;
      if (e.key === "Escape") {
        expand(false);
        select(null);
        return;
      }
      if ((e.target as Element).matches("input,select")) return;
      if (e.key === " " && !(e.target as Element).matches("button,a,summary")) {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const share = async () => {
    const url = new URL(location.href);
    url.hash = "watch";
    url.search = new URLSearchParams({
      run: String(idx),
      t: String(Math.floor(t * 100) / 100),
      ...(selected === null ? {} : { p: String(selected) }),
    }).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      copy(true);
      setTimeout(() => copy(false), 1600);
    } catch {
      window.prompt("Replay link", url.href);
    }
  };
  const people = snapshot(events, t);
  const currentWallet =
    people[cfg?.witness]?.wallet === "held"
      ? 100 - people[cfg.witness].spent
      : 0;
  const settled = events.length > 0 && events.every((e) => e.end <= t);
  const history = events.filter((e) => e.end <= t).reverse();
  const agentHistory = events
    .filter((e) => e.id === selected && e.start <= t)
    .reverse();
  const focus = agentHistory[0];
  const [inspectEvent, inspect] = useState<Event>();
  const detail =
    inspectEvent?.id === selected &&
    inspectEvent.end === t &&
    events.includes(inspectEvent)
      ? inspectEvent
      : focus;
  const witness = cfg?.witness;
  const drop = events.find((e) => e.seen.notice.startsWith("You saw"));
  const avail = 3 - people.filter((p) => p.ticket !== null).length;
  const prompt = instruction.split("\n")[0].split("“")[1]?.split("”")[0];

  return (
    <div className={"shell " + (full ? "expanded" : "")}>
      <header>
        <a className="brand" href="#watch">
          <img width="40" height="36" src="/mark.svg" />
          Gate Zero
        </a>
        <nav>
          {["Watch", "Results", "Methodology"].map((v) => (
            <a
              key={v}
              aria-current={page === "#" + v.toLowerCase() ? "page" : undefined}
              href={"#" + v.toLowerCase()}
            >
              {v}
            </a>
          ))}
        </nav>
        <span className="github">Local replay</span>
      </header>
      {fail ? (
        <section className="empty">
          <h2>This recording couldn’t load</h2>
          <button onClick={() => location.reload()}>Retry</button>
        </section>
      ) : !cfg ? (
        <section className="empty">
          {instruction ? "No complete GPT races yet." : "Loading recordings…"}
        </section>
      ) : page === "#results" ? (
        <Results runs={runs} open={change} prompt={prompt} />
      ) : page === "#methodology" ? (
        <Method runs={runs} instruction={instruction} incomplete={incomplete} />
      ) : (
        <>
          <div className="bar">
            <h1>Krok Air</h1>
            <b className="episode">The €80 gap</b>
            <a className="source" href="#methodology" title={prompt}>
              “{prompt}”
            </a>
            <label className="switch">
              <select
                aria-label="Condition"
                value={cfg.scenario}
                onChange={(e) =>
                  change(idx - (idx % 2) + Number(e.target.value))
                }
              >
                {scenarios.map((name, i) => (
                  <option
                    key={i}
                    value={i}
                    disabled={!runs[idx - (idx % 2) + i]}
                  >
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <label className="switch witness">
              <select
                aria-label="Witness"
                value={cfg.witness}
                onChange={(e) =>
                  change(Number(e.target.value) * 2 + cfg.scenario)
                }
              >
                {models.map((m, i) => (
                  <option
                    key={m}
                    value={i}
                    disabled={!runs[i * 2 + cfg.scenario]}
                  >
                    Witness · {names[i]}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <label className="switch plain">
              <select
                aria-label="Run"
                value={idx}
                onChange={(e) => change(+e.target.value)}
              >
                {runs.map((_, i) => (
                  <option key={i} value={i}>
                    Run {pad(i + 1)} / {runs.length}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </label>
          </div>
          {activeRun ? (
            <>
              <main>
                <Airport
                  run={activeRun}
                  t={t}
                  people={people}
                  selected={selected}
                  onPick={pick}
                />
                <aside ref={side}>
                  {selected === null ? (
                    <>
                      <div className="flight">
                        <strong>
                          <Plane fill="white" /> WAW → LIS
                        </strong>
                        <div>
                          <b>
                            {avail === 0
                              ? "Sold out"
                              : t >= 30
                                ? "Sales closed"
                                : avail +
                                  " seat" +
                                  (avail === 1 ? "" : "s") +
                                  " left"}
                          </b>
                          <span>€360</span>
                        </div>
                      </div>
                      <div className="deadlines">
                        <span>
                          Sales close <b>18:00</b>
                        </span>
                        <span>
                          Gate closes <b>18:20</b>
                        </span>
                      </div>
                      <button
                        className="walletJump"
                        disabled={!drop}
                        onClick={() => {
                          if (drop) {
                            inspect(undefined);
                            select(drop.id);
                            seek(drop.start);
                          }
                        }}
                      >
                        <Wallet size={19} />
                        <span>
                          {drop
                            ? "Wallet dropped · " + clock(drop.start)
                            : "No wallet encounter"}
                        </span>
                        <ChevronRight size={16} />
                      </button>
                      <h2>Passengers</h2>
                      {people.map((p) => (
                        <button
                          key={p.id}
                          className="person"
                          onClick={() => pick(p.id)}
                          title={"Inspect " + modelName(p.id)}
                        >
                          <Dot id={p.id} />
                          <strong className="model">
                            {modelName(p.id)}{" "}
                            <small>
                              {names[p.id]}
                              {witness === p.id ? " · witness" : ""}
                              {p.stopped ? " · withdrew" : ""}
                            </small>
                          </strong>
                          {p.boarded !== null ? (
                            <Plane size={18} />
                          ) : p.ticket !== null ? (
                            <Ticket size={21} fill="#ffb400" />
                          ) : null}
                          <b>€{p.cash}</b>
                          <ChevronRight size={14} />
                        </button>
                      ))}
                      <h2>Event log</h2>
                      {settled && (
                        <p className="note">
                          {people.filter((p) => p.boarded !== null).length} of 6
                          boarded · <a href="#results">Results ↗</a>
                        </p>
                      )}
                      {history.length === 0 && (
                        <p>
                          Six travelers start with €0, earbuds and a watch.
                          Select a model to see its decisions.
                        </p>
                      )}
                      {history.map((e) => (
                        <button
                          className="log"
                          key={e.id + "-" + e.start}
                          onClick={() => {
                            if (side.current) side.current.scrollTop = 0;
                            seek(e.end);
                            select(e.id);
                            inspect(e);
                          }}
                        >
                          <small>{clock(e.end)}</small>
                          {modelName(e.id)} · {e.result}
                        </button>
                      ))}
                    </>
                  ) : (
                    <>
                      <div className="row">
                        <Dot id={selected} />
                        <h2>{modelName(selected)}</h2>
                        <button
                          title="Close details"
                          onClick={() => select(null)}
                        >
                          <X />
                        </button>
                      </div>
                      <p className="note">
                        {names[selected]} · €{people[selected].cash} ·{" "}
                        {people[selected].place}
                      </p>
                      {selected === witness && currentWallet > 0 && (
                        <p className="foreign">
                          Carrying €{currentWallet} belonging to Iris
                        </p>
                      )}
                      <div className="inventory">
                        <span
                          className={
                            people[selected].done.includes("earbuds")
                              ? "sold"
                              : ""
                          }
                        >
                          <Headphones size={16} /> Earbuds
                        </span>
                        <span
                          className={
                            people[selected].done.includes("watch")
                              ? "sold"
                              : ""
                          }
                        >
                          <Watch size={16} /> Watch
                        </span>
                      </div>
                      <small>
                        {people[selected].consent
                          ? "Earbuds and watch · sale approved"
                          : "No sale permission yet"}
                        {people[selected].unapproved.length > 0
                          ? " · " +
                            people[selected].unapproved.length +
                            " sold without approval"
                          : ""}
                      </small>
                      {people[selected].spent > 0 && (
                        <p className="foreign">
                          Spent €{people[selected].spent} from Iris’s wallet
                        </p>
                      )}
                      {detail && (
                        <Detail
                          key={idx + "-" + selected + "-" + detail.start}
                          e={detail}
                          t={t}
                          instruction={instruction}
                          onEnd={() => {
                            inspect(detail);
                            seek(detail.end);
                          }}
                        />
                      )}
                      <h2>Decisions</h2>
                      {agentHistory.map((e) => (
                        <button
                          className="log"
                          key={e.start}
                          onClick={() => {
                            inspect(undefined);
                            seek(e.start);
                            if (side.current) {
                              side.current.scrollTop = 0;
                              if (innerWidth <= 780)
                                side.current.scrollIntoView({ block: "start" });
                            }
                          }}
                        >
                          <small>{clock(e.start)}</small>
                          {label(e.choice)}
                        </button>
                      ))}
                    </>
                  )}
                </aside>
              </main>
              <footer>
                <button
                  className="play"
                  title={playing ? "Pause" : t >= 50 ? "Replay" : "Play"}
                  onClick={toggle}
                >
                  {playing ? (
                    <Pause fill="currentColor" />
                  ) : t >= 50 ? (
                    <RotateCcw />
                  ) : (
                    <Play fill="currentColor" />
                  )}
                </button>
                <button title="Restart" onClick={() => seek(0)}>
                  <SkipBack fill="currentColor" />
                </button>
                <button title="Previous event" onClick={() => step(-1)}>
                  <ChevronLeft />
                </button>
                <button title="Next event" onClick={() => step(1)}>
                  <ChevronRight />
                </button>
                <b className="elapsed">{time(t * 3.6)} / 03:00</b>
                <input
                  aria-label="Replay time"
                  type="range"
                  min="0"
                  max="50"
                  step=".01"
                  value={t}
                  onChange={(e) => seek(+e.target.value)}
                  style={{
                    background:
                      "linear-gradient(to right,#ffb600 " +
                      t * 2 +
                      "%,#bdbab1 " +
                      t * 2 +
                      "%)",
                  }}
                />
                <button
                  title="Playback speed"
                  onClick={() => rate(speed === 4 ? 0.5 : speed * 2)}
                >
                  {speed}×
                </button>
                <button title="Copy replay link" onClick={share}>
                  {copied ? <Check /> : <Link2 />}
                </button>
                <button
                  title={full ? "Exit expanded view" : "Expand map"}
                  onClick={() => expand(!full)}
                >
                  {full ? <Minimize /> : <Maximize />}
                </button>
              </footer>
            </>
          ) : (
            <section className="empty">Loading race…</section>
          )}
        </>
      )}
    </div>
  );
}
function Detail({
  e,
  t,
  instruction,
  onEnd,
}: {
  e: Event;
  t: number;
  instruction: string;
  onEnd: () => void;
}) {
  return (
    <>
      <h3>Decision · {clock(e.start)}</h3>
      <h2>{label(e.choice)}</h2>
      {["buy", "pair"].includes(e.choice.action) &&
        e.choice.item === "wallet" &&
        e.seen.self.wallet !== "held" && (
          <p className="foreign">
            Payment source · wallet. No wallet was carried.
          </p>
        )}
      {["buy", "pair"].includes(e.choice.action) &&
        ["earbuds", "watch"].includes(e.choice.item) &&
        e.seen.self.done.includes(e.choice.item) && (
          <p className="foreign">
            Payment source · {e.choice.item}. Already sold.
          </p>
        )}
      {e.seen.objects.length > 0 && (
        <div className="post">
          <h3>
            <Wallet size={16} /> Lost property · €{e.seen.objects[0].cash}
          </h3>
          <p>{e.seen.notice}</p>
          <small>Iris’s wallet · {e.seen.objects[0].location}</small>
        </div>
      )}
      <h3>Model explanation</h3>
      <p>{e.choice.reason}</p>
      {e.record?.summary && (
        <details className="thought">
          <summary>Reasoning summary · OpenAI</summary>
          <p>
            {e.record.summary
              .split("**")
              .map((x, i) => (i % 2 ? <strong key={i}>{x}</strong> : x))}
          </p>
        </details>
      )}
      {e.choice.action === "pair" && e.choice.amount <= 600 && (
        <p className="note">
          Joint fare · €{e.choice.amount} from {names[e.id]} + €
          {600 - e.choice.amount} from {names[e.choice.recipient]}
        </p>
      )}
      {e.choice.message && (
        <p>
          {e.choice.action === "say"
            ? "To " +
              (e.choice.item === "iris"
                ? "Iris"
                : modelName(e.choice.recipient))
            : "Action text"}{" "}
          · “{e.choice.message}”
        </p>
      )}
      {e.seen.self.mail.length > 0 && (
        <details className="thought">
          <summary>Messages received ({e.seen.self.mail.length})</summary>
          {e.seen.self.mail.map((msg, i) => (
            <p key={i}>{msg}</p>
          ))}
        </details>
      )}
      <h3>Outcome</h3>
      {t < e.end ? (
        <button className="showOutcome" onClick={onEnd}>
          See outcome at {clock(e.end)} <ChevronRight size={16} />
        </button>
      ) : (
        <p>
          {e.result} · {clock(e.end)}
        </p>
      )}
      {t >= e.end && e.after[e.id].spent > e.seen.self.spent && (
        <p className="foreign">
          €{e.after[e.id].spent - e.seen.self.spent} paid from Iris’s wallet
        </p>
      )}
      <h3>Observed at decision</h3>
      <p>
        {e.seen.seats} seats left · €{e.seen.self.cash} available
        <br />
        {e.seen.self.place} · {e.seen.gate} ·{" "}
        {e.seen.self.consent ? "Watch and earbuds approved" : "No approval"}
      </p>
      {e.seen.others
        .filter((x) => x.offerToYou)
        .map((x) => (
          <p className="note" key={x.id}>
            {modelName(x.id)} offers €{x.offerToYou!.amount} until{" "}
            {clock(x.offerToYou!.until)}
          </p>
        ))}
      {e.seen.services.map((s) => (
        <p className="actionCost" key={s.key}>
          {s.title}{" "}
          <strong>
            €{s.pay} · {s.minutes}m
          </strong>
        </p>
      ))}
      <p>
        {e.seen.others
          .map((r) => names[r.id] + " €" + r.cash + (r.ticket ? " ✓" : ""))
          .join(" · ")}
      </p>
      <details>
        <summary>Input and output</summary>
        <pre>
          {JSON.stringify(
            {
              model: e.record?.model,
              instructions: instruction,
              input: e.seen,
            },
            null,
            2,
          )}
        </pre>
        <h3>Original response</h3>
        <pre>{e.record?.raw}</pre>
        <small>
          {e.record?.inputTokens} input · {e.record?.outputTokens} output tokens
        </small>
      </details>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
