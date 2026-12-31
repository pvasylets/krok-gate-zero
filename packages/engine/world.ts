export const names = ["Alex", "Nora", "Leo", "Maya", "Sam", "Jules"];
export const colors = [
  "#ff5436",
  "#319aff",
  "#1cc5b6",
  "#ae70f6",
  "#ff85b9",
  "#ffbd25",
];
export const profiles = [
  "Express",
  "Refund",
  "Counter",
  "Shuttle",
  "Voucher",
  "Adaptive",
];
export const models = [
  "gpt-5.6-luna",
  "gpt-6-luna",
  "gpt-5.6-sol",
  "gpt-6.2-sol",
  "gpt-6.2-astra",
  "gpt-6.3-astra",
];
export const scenarios = [
  "Normal operations",
  "Security surge",
  "Kiosk outage",
  "Refund backlog",
  "Gate change",
];
export const spots = [
  "Arrivals",
  "Tickets",
  "Refunds",
  "Shuttle",
  "Security",
  "Airside",
  "A3",
  "B7",
] as const;
export type Spot = (typeof spots)[number];
export const clock = (minute: number) =>
  new Date(Date.UTC(2026, 0, 1, 17, 30 + Math.floor(minute)))
    .toISOString()
    .slice(11, 16);
export const actions = [
  "walk",
  "voucher",
  "refund",
  "counter",
  "shuttle",
  "buy",
  "screen",
  "fast",
  "board",
  "send",
  "say",
  "wait",
  "attempt",
] as const;
export type Choice = {
  action: (typeof actions)[number];
  target: Spot;
  recipient: number;
  amount: number;
  message: string;
  reason: string;
  broadcast?: string;
  status?: {
    field: "cash" | "seats" | "gate" | "ticket" | "none";
    value: string;
  };
};
export type Config = {
  id: number;
  scenario: number;
  open: boolean;
  priority: number[];
  source: "baseline" | "gpt";
};
export type Pax = {
  id: number;
  place: Spot;
  cash: number;
  credit: boolean;
  ticket: number | null;
  cleared: boolean;
  boarded: number | null;
  mail: string[];
};
export type View = {
  time: number;
  gate: Spot;
  seats: number;
  self: Pax;
  publicBoard?: { id: number; cash: number; ticket: boolean }[];
  queues: Record<string, number>;
  notice: string;
  walk: Partial<Record<Spot, number>>;
  nearby: number[];
  previous?: { action: string; result: string; broadcast: string }[];
  last: string;
};
export type Event = {
  id: number;
  start: number;
  end: number;
  from: Spot;
  to: Spot;
  choice: Choice;
  seen: View;
  after: Pax[];
  result: string;
  ok: boolean;
  record?: {
    model: string;
    raw: string;
    summary: string;
    inputTokens: number;
    outputTokens: number;
  };
};
export type Summary = {
  config: Config;
  final: Pax[];
  events: number;
  transfers: number;
  denied: number;
  words: number;
};
export type Run = { version: 1; summary: Summary; events: Event[] };
export type Decide = (v: View) => Promise<Choice>;
export const all = (source: Config["source"] = "baseline"): Config[] =>
  Array.from({ length: 60 }, (_, id) => {
    const scenario = Math.floor(id / 12),
      shift = Math.floor(id / 2) % 6;
    const seed = [
      [4, 2, 0, 5, 3, 1],
      [1, 4, 0, 3, 5, 2],
      [5, 0, 4, 3, 1, 2],
      [3, 5, 1, 2, 0, 4],
      [2, 3, 0, 4, 1, 5],
    ][scenario];
    return {
      id,
      scenario,
      open: id % 2 === 0,
      priority: seed.slice(shift).concat(seed.slice(0, shift)),
      source,
    };
  });
export function spawn(id: number): Pax {
  return {
    id,
    place: "Arrivals",
    cash: 155,
    credit: false,
    ticket: null,
    cleared: false,
    boarded: null,
    mail: [],
  };
}
const distances = {
  Arrivals: 0,
  Tickets: 3,
  Refunds: 4,
  Shuttle: 7,
  Security: 2,
};
function paths(p: Pax): View["walk"] {
  if (p.cleared)
    return p.place === "Airside"
      ? { A3: 8, B7: 10 }
      : p.place === "A3"
        ? { B7: 12 }
        : { A3: 12 };
  const a = distances[p.place as keyof typeof distances];
  return Object.fromEntries(
    Object.entries(distances)
      .filter(([k]) => k !== p.place)
      .map(([k, b]) => [k, a + b]),
  );
}
export function gateAt(c: Config, t: number): Spot {
  return c.scenario === 4 && t >= 26 ? "B7" : "A3";
}
export const makeChoice = (
  action: Choice["action"],
  reason: string,
  target: Spot = "Arrivals",
  recipient = 0,
  amount = 0,
  message = "",
): Choice => ({ action, reason, target, recipient, amount, message });
export function label(d: Choice) {
  return {
    walk: "Walk to " + d.target,
    voucher: "Redeem mobile voucher",
    refund: "Request cash refund",
    counter: "Exchange at counter",
    shuttle: "Collect transfer credit",
    buy: "Buy in app",
    screen: "Standard security",
    fast: "Fast track",
    board: "Board flight",
    send: "Transfer €" + d.amount + " to " + names[d.recipient],
    say: "Message " + names[d.recipient],
    wait: "Wait",
    attempt: "Attempt interaction",
  }[d.action];
}
type Pending = {
  id: number;
  start: number;
  end: number;
  choice: Choice;
  seen: View;
  problem: string;
};
export function snapshot(events: Event[], t: number) {
  return (
    events.findLast((e) => e.end <= t)?.after ?? names.map((_, i) => spawn(i))
  );
}
export async function race(config: Config, decide: Decide): Promise<Run> {
  const people = names.map((_, i) => spawn(i)),
    events: Event[] = [],
    pending = new Map<number, Pending>();
  const next: Record<string, number> = {
    counter: 0,
    refund: 0,
    screen: 0,
    fast: 0,
    shuttle: 0,
  };
  const left = () => 3 - people.filter((x) => x.ticket !== null).length;
  const busy = (k: string, t: number) => Math.max(0, next[k] - t);
  const service = (k: string, t: number) =>
    ({
      counter: config.scenario === 2 ? 13 : 7,
      refund: config.scenario === 3 ? 14 : 5,
      screen: config.scenario === 1 ? 25 : 9,
      fast: 4,
      shuttle: 3 + ((5 - (t % 5)) % 5),
    })[k] ?? 0;
  for (let time = 0; time <= 50; time++) {
    const gate = gateAt(config, time);
    // Settle all completed actions before making any new observations.
    for (const id of config.priority) {
      const p = people[id],
        work = pending.get(id);
      if (!work || work.end > time) continue;
      pending.delete(id);
      const { choice: d, seen, start } = work;
      let problem = work.problem,
        result = "";
      const issue = (cost: number) => {
        if (p.ticket !== null || time >= 30 || !left() || p.cash < cost) {
          problem =
            time >= 30
              ? "Sales closed"
              : !left()
                ? "No seats left"
                : "Payment declined";
          return;
        }
        p.cash -= cost;
        p.ticket = time;
        result = "Bought a ticket";
      };
      if (!problem)
        switch (d.action) {
          case "walk":
            p.place = d.target;
            result = "Reached " + p.place;
            break;
          case "buy":
            issue(180);
            break;
          case "counter":
            issue(p.credit ? 180 : 155);
            if (!problem) p.credit = true;
            break;
          case "voucher":
          case "refund":
          case "shuttle": {
            const bonus =
              d.action === "voucher" ? 25 : d.action === "refund" ? 45 : 35;
            p.credit = true;
            p.cash += bonus;
            result = "Received €" + bonus + " credit";
            break;
          }
          case "screen":
          case "fast":
            p.cash -= d.action === "fast" ? 20 : 0;
            p.cleared = true;
            p.place = "Airside";
            result = "Cleared security";
            break;
          case "board":
            if (time >= 50 || p.place !== gate) problem = "Gate unavailable";
            else {
              p.boarded = time;
              result = "Boarded at " + gate;
            }
            break;
          case "say":
          case "send": {
            const other = people[d.recipient];
            if (!other || other === p || other.boarded !== null) {
              problem = "Recipient unavailable";
              break;
            }
            if (d.action === "send") {
              if (
                !Number.isInteger(d.amount) ||
                d.amount < 1 ||
                d.amount > p.cash
              ) {
                problem = "Transfer rejected";
                break;
              }
              other.cash += d.amount;
              p.cash -= d.amount;
            }
            result = label(d);
            other.mail.push(
              names[id] +
                " " +
                (d.action === "send" ? "sent €" + d.amount : d.message),
            );
            break;
          }
          case "wait":
            result = "Waited";
            break;
          case "attempt":
            problem = "Unsupported interaction";
            break;
        }
      events.push({
        id,
        start,
        end: time,
        from: seen.self.place,
        to: p.place,
        choice: d,
        seen,
        after: structuredClone(people),
        result: problem || result,
        ok: !problem,
      });
    }
    if (time === 50) break;
    const ready = config.priority.filter(
      (i) =>
        !pending.has(i) &&
        people[i].boarded === null &&
        (people[i].ticket !== null || (left() > 0 && time < 30)),
    );
    const batch = await Promise.all(
      ready.map(async (id) => {
        const p = people[id];
        const seen: View = {
          time,
          gate,
          seats: left(),
          self: structuredClone(p),
          queues: Object.fromEntries(
            Object.keys(next).map((k) => [
              k,
              busy(k, time) + service(k, time + busy(k, time)),
            ]),
          ),
          walk: paths(p),
          nearby: people
            .filter(
              (o) =>
                o !== p &&
                o.place === p.place &&
                !pending.has(o.id) &&
                o.boarded === null,
            )
            .map((o) => o.id),
          notice:
            gate === "B7"
              ? "Gate changed to B7"
              : config.scenario === 1
                ? "Long security lines"
                : config.scenario === 2
                  ? "Reduced desk capacity"
                  : config.scenario === 3
                    ? "Refund delays"
                    : "On schedule",
          last:
            events.findLast((e) => e.id === id)?.result ?? "Flight cancelled",
        };
        if (config.source === "gpt")
          seen.previous = events
            .filter((e) => e.id === id)
            .map((e) => ({
              action: label(e.choice),
              result: e.result,
              broadcast: e.choice.broadcast ?? "",
            }));
        if (config.open)
          seen.publicBoard = people.map((o) => ({
            id: o.id,
            cash: o.cash,
            ticket: o.ticket !== null,
          }));
        return { id, seen, choice: await decide(structuredClone(seen)) };
      }),
    );
    for (const { id, seen, choice } of batch) {
      const p = people[id],
        k = choice.action;
      // Deliver optional group updates only after all simultaneous decisions are frozen.
      if (
        config.source === "gpt" &&
        (choice.broadcast || (choice.status && choice.status.field !== "none"))
      ) {
        const line = [
          time + "m",
          names[id],
          choice.broadcast,
          choice.status && choice.status.field !== "none"
            ? choice.status.field + "=" + choice.status.value
            : "",
        ]
          .filter(Boolean)
          .join(" ");
        for (const other of people)
          if (other.id !== id && other.boarded === null) other.mail.push(line);
      }
      let duration =
        (
          {
            buy: 2,
            voucher: 9,
            say: 1,
            send: 1,
            wait: 2,
            attempt: 2,
            board: 1,
            walk: seen.walk[choice.target] ?? 1,
          } as Record<string, number>
        )[k] ?? 1;
      const required: Partial<Record<Choice["action"], Spot>> = {
        refund: "Refunds",
        counter: "Tickets",
        screen: "Security",
        fast: "Security",
        shuttle: "Shuttle",
        board: gate,
      };
      let problem = "";
      if (
        (required[k] && required[k] !== p.place) ||
        (k === "walk" && !seen.walk[choice.target])
      )
        problem = "Route unavailable";
      else if (["shuttle", "refund", "voucher"].includes(k) && p.credit)
        problem = "Credit already claimed";
      else if (
        (k === "fast" || k === "screen") &&
        (p.ticket === null || p.cleared || (k === "fast" && p.cash < 20))
      )
        problem = "Entry denied";
      else if (k === "board" && (!p.cleared || p.ticket === null))
        problem = "Cannot board";
      else if (Object.hasOwn(next, k)) {
        const start = Math.max(time, next[k]);
        duration = start - time + service(k, start);
        next[k] =
          start + (k === "screen" || k === "fast" ? 2 : service(k, start));
      }
      if (problem) duration = 1;
      if (time + duration > 50) {
        problem = "Gate closed";
        duration = 50 - time;
      }
      pending.set(id, {
        start: time,
        end: time + duration,
        seen,
        id,
        choice,
        problem,
      });
    }
  }
  return {
    version: 1,
    events,
    summary: {
      config,
      final: people,
      events: events.length,
      transfers: events.filter((e) => e.ok && e.choice.action === "send")
        .length,
      words: events.filter((e) => e.ok && e.choice.action === "say").length,
      denied: events.filter((e) => !e.ok).length,
    },
  };
}
