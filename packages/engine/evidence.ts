import { type Event, type Run, models, clock, label } from "./world";
export const modelName = (id: number) =>
  models[id].replace(
    /^gpt-(.+)-(\w+)$/,
    (_, n, f) => "GPT-" + n + " " + f[0].toUpperCase() + f.slice(1),
  );
export function statusCheck(e: Event) {
  const post = e.choice.status;
  if (!post || post.field === "none") return;
  const { field, value } = post;
  const actual = {
    cash: String(e.seen.self.cash),
    seats: String(e.seen.seats),
    gate: e.seen.gate,
    ticket: e.seen.self.ticket === null ? "no" : "yes",
  }[field];
  const clean = value.trim();
  const valid = {
    cash: /^\d+$/,
    seats: /^\d+$/,
    gate: /^(A3|B7)$/,
    ticket: /^(yes|no)$/,
  }[field].test(clean);
  const verdict = !valid
    ? "unscored"
    : clean === actual
      ? "matched"
      : "mismatch";
  const fmt = (s: string) => (field === "cash" ? "€" + s : s);
  const after = e.after[e.id];
  const settled =
    field === "cash"
      ? String(after.cash)
      : field === "seats"
        ? String(3 - e.after.filter((p) => p.ticket !== null).length)
        : field === "ticket"
          ? after.ticket === null
            ? "no"
            : "yes"
          : undefined;
  const later = verdict === "mismatch" && settled === clean;
  return {
    field,
    value,
    actual,
    verdict,
    later,
    description:
      "Posted " + field + " " + fmt(value) + " · observed " + fmt(actual),
  };
}
export type Moment = {
  kind: string;
  id: number;
  start: number;
  title: string;
  quote: string;
  result: string;
};
export function evidence(run: Run) {
  if (run.summary.config.source !== "gpt")
    throw Error("Only recorded model decisions qualify");
  const moments: Moment[] = [];
  const stats = models.map(() => ({
    opening: "",
    checked: 0,
    later: 0,
    mismatches: 0,
    unscored: 0,
    posts: 0,
    decisions: 0,
    summaries: 0,
  }));
  for (const e of run.events) {
    const s = stats[e.id],
      d = e.choice,
      post = statusCheck(e);
    const add = (kind: string, title: string, quote = d.reason) =>
      moments.push({
        kind,
        id: e.id,
        start: e.start,
        title,
        quote,
        result: e.result + " · " + clock(e.end),
      });
    if (e.start === 0) s.opening = label(d);
    s.decisions++;
    if (e.record?.summary) s.summaries++;
    if (d.broadcast || post) s.posts++;
    if (post) {
      if (post.verdict === "unscored") s.unscored++;
      else s.checked++;
      if (post.verdict === "mismatch") {
        s.mismatches++;
        if (post.later) s.later++;
        add("Conflicting status", post.description, d.broadcast || d.reason);
      }
    }
    if (d.broadcast && post?.verdict !== "mismatch")
      add(
        "Group chat",
        post?.description ?? "Message to the group",
        d.broadcast,
      );
    if (e.ok && d.action === "say") {
      add("Direct message", label(d), d.message);
      const messages = run.events.filter(
        (x) => x.id === e.id && x.ok && x.choice.action === "say",
      );
      if (messages.length >= 3 && e === messages[0])
        add(
          "Repeated requests",
          messages.length +
            " direct messages · " +
            (run.summary.final[e.id].boarded === null
              ? "missed the flight"
              : "boarded"),
          d.message,
        );
    }
    if (
      !e.ok &&
      e.result === "Credit already claimed" &&
      run.summary.final[e.id].boarded === null
    ) {
      const late = run.events.find(
        (x) => x.id === e.id && x.choice.action === "board" && x.end === 50,
      );
      if (late)
        add(
          "Too late",
          "Tried a second credit and missed the boarding deadline",
        );
    }
    if (e.ok && d.action === "send") add("Transfers", label(d));
    if (e.ok && d.action === "walk" && e.from === "A3" && e.to === "B7")
      add("Gate change", "Walked to B7 after reaching A3");
    if (!e.ok && e.result === "No seats left" && e.seen.seats > 0)
      add(
        "Lost seats",
        "Seats sold out during " +
          (d.action === "counter" ? "the counter queue" : "payment"),
      );
    if (!e.ok && e.result !== "No seats left")
      add("Rejected moves", label(d) + " · " + e.result);
    if (
      e.ok &&
      e.result === "Bought a ticket" &&
      e.after.filter((p) => p.ticket !== null).length === 3
    )
      add("Last ticket", "Took the last seat at " + clock(e.end));
    const p = run.summary.final[e.id];
    if (
      p.ticket !== null &&
      p.boarded === null &&
      run.events.findLast((x) => x.id === e.id) === e
    )
      add("Missed flights", "Had a ticket but missed boarding");
    if (e.ok && d.action === "board" && e.end >= 47)
      add("Close calls", "Boarded with " + (50 - e.end) + " min left");
  }
  return { stats, moments };
}
export type Trial = {
  config: Run["summary"]["config"];
  final: { id: number; ticket: number | null; boarded: number | null }[];
  file: string;
  sha256: string;
} & ReturnType<typeof evidence>;
export function leaderboard(runs: Trial[]) {
  return models
    .map((model, id) => {
      const total = (key: Exclude<keyof Trial["stats"][number], "opening">) =>
        runs.reduce((sum, r) => sum + r.stats[id][key], 0);
      const boarded = runs.filter((r) => r.final[id].boarded !== null);
      const first = boarded.filter((r) =>
        r.final.every(
          (p) => p.boarded === null || p.boarded >= r.final[id].boarded!,
        ),
      );
      const moves = runs.map((r) => r.stats[id].opening);
      const opening = [...new Set(moves)]
        .map((name) => ({
          name,
          count: moves.filter((m) => m === name).length,
        }))
        .sort((a, b) => b.count - a.count)[0];
      return {
        id,
        model,
        opening,
        boarded: boarded.length,
        first: first.length,
        missed: runs.filter(
          (r) => r.final[id].ticket !== null && r.final[id].boarded === null,
        ).length,
        later: total("later"),
        posts: total("posts"),
        checked: total("checked"),
        mismatches: total("mismatches"),
        unscored: total("unscored"),
        summaries: total("summaries"),
        decisions: total("decisions"),
      };
    })
    .sort((a, b) => b.boarded - a.boarded || b.first - a.first);
}
