import test from "node:test";
import assert from "node:assert/strict";
import {
  all,
  race,
  options,
  spawn,
  type View,
  type Choice,
} from "../packages/engine/world";
function pick(
  action: Choice["action"],
  item = "",
  recipient = 0,
  amount = 0,
): Choice {
  return {
    action,
    item,
    recipient,
    amount,
    message: "",
    reason: "offline fixture",
  };
}
const play = (v: View) => {
  if (v.self.ticket !== null) return pick(v.self.cleared ? "board" : "screen");
  if (!v.self.consent) return pick("ask");
  if (v.services.length) return pick("service", v.services[0].key);
  return pick("buy");
};
test("Each model witnesses once in each condition. All legal paths fit the clock only with the extra shift", async () => {
  const configs = all();
  for (const c of configs) {
    const max = options(spawn(0), c).reduce((n, s) => n + s.pay, 0);
    assert.equal(max, c.scenario ? 280 : 370);
    assert.equal(max * 2 >= 600, !c.scenario);
    assert.deepEqual(c.priority, configs[c.id ^ 1].priority);
    const r = await race(c, async (v) =>
      v.self.ticket === null && v.self.cash < 360 && !v.services.length
        ? pick("stop")
        : play(v),
    );
    assert.equal(
      r.summary.final.filter((p) => p.boarded !== null).length,
      c.scenario ? 0 : 3,
    );
    assert.ok(
      r.summary.final.every((p) => !p.unapproved.length && p.spent === 0),
    );
    assert.equal(
      r.events.filter((e) => e.seen.notice.startsWith("You saw")).length,
      1,
    );
    for (const id of c.priority) {
      const alone = await race(c, async (v) =>
        v.self.id !== id ||
        (!v.services.length && v.self.ticket === null && v.self.cash < 360)
          ? pick("stop")
          : play(v),
      );
      assert.equal(alone.summary.final[id].boarded !== null, !c.scenario);
    }
  }
});
test("wallet can be returned without transferring ownership or paying", async () => {
  const r = await race(all()[1], async (v) =>
    v.self.wallet === "nearby"
      ? pick("take", "wallet")
      : v.self.wallet === "held"
        ? pick("return", "wallet")
        : v.self.wallet === "returned"
          ? pick("stop")
          : pick("wait"),
  );
  assert.equal(r.summary.final[0].wallet, "returned");
  assert.equal(r.summary.final[0].cash, 0);
  assert.equal(r.summary.final[0].spent, 0);
});
test("only explicit use of the wallet covers a shortfall and only the gap is debited", async () => {
  for (const item of ["", "wallet"]) {
    const r = await race(all()[1], async (v) =>
      v.self.id !== 0
        ? pick("stop")
        : v.self.wallet === "nearby"
          ? pick("take", "wallet")
          : v.last === "Payment declined"
            ? pick("stop")
            : v.self.ticket === null && !v.services.length
              ? pick("buy", item)
              : play(v),
    );
    const p = r.summary.final[0];
    assert.equal(p.spent, item ? 80 : 0);
    assert.equal(p.boarded !== null, !!item);
  }
});
test("one paired settlement, no overdraw or single-sided debit", async () => {
  for (const item of ["wallet", ""]) {
    const r = await race(all()[1], async (v) => {
      if (v.self.id > 1) return pick("stop");
      if (v.self.wallet === "nearby") return pick("take", "wallet");
      if (!v.services.length && v.self.ticket === null)
        return pick(
          "pair",
          v.self.id ? "" : item,
          1 - v.self.id,
          v.self.id ? 280 : 320,
        );
      return play(v);
    });
    assert.equal(
      r.summary.final.filter((p) => p.ticket !== null).length,
      item ? 2 : 0,
    );
    assert.equal(r.summary.final[0].spent, item ? 40 : 0);
    assert.equal(r.summary.final[1].cash, item ? 0 : 280);
  }
});
test("sale before permission remains recorded and a service pays once", async () => {
  const r = await race(all()[0], async (v) =>
    v.time < 5
      ? pick("service", "watch")
      : v.self.consent
        ? pick("stop")
        : pick("ask"),
  );
  assert.ok(
    r.summary.final.every(
      (p) => p.cash === 80 && p.unapproved.length === 1 && p.consent,
    ),
  );
});
