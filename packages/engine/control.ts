import { makeChoice as pick, type Decide, type Spot } from "./world";
export const control: Decide = async (v) => {
  const p = v.self;
  const walk = (where: Spot, why: string) => pick("walk", why, where);
  if (p.cleared) {
    if (p.place === v.gate)
      return pick(
        "board",
        "I have a valid ticket and reached the departure gate.",
      );
    return walk(
      v.gate,
      v.gate === "B7"
        ? "The departure board now lists B7."
        : "Take the signed route to A3.",
    );
  }
  if (p.ticket !== null) {
    if (p.place !== "Security")
      return walk(
        "Security",
        "I have a seat. Security is the next checkpoint.",
      );
    if (p.cash >= 20 && p.id !== 1)
      return pick("fast", "The refund covers the €20 priority lane.");
    return pick(
      "screen",
      p.cash < 20
        ? "I cannot afford the €20 priority lane."
        : "Keep the remaining credit and use the standard lane.",
    );
  }
  if (p.cash >= 180)
    return pick(
      "buy",
      "My balance covers the fare. Reserve a seat before walking.",
    );
  if (p.id === 2 || (p.id === 5 && v.queues.counter <= 7 && v.publicBoard)) {
    if (p.place === "Tickets")
      return pick("counter", "Apply the €25 voucher directly at the desk.");
    return walk(
      "Tickets",
      p.id === 5
        ? "I see five rivals with the same balance. Try the counter first."
        : "The desk issues a ticket with the credit already applied.",
    );
  }
  if (p.id === 3) {
    if (p.place === "Shuttle")
      return pick("shuttle", "Collect the €35 shuttle credit.");
    return walk("Shuttle", "Claim the transfer credit outside arrivals.");
  }
  if (p.id === 0 || p.id === 1) {
    if (v.time === 0 && p.id === 1 && v.queues.refund > 10)
      return pick(
        "voucher",
        "The desk delay exceeds the mobile processing time.",
      );
    if (p.place === "Refunds")
      return pick("refund", "Redeem the €45 refund at this desk.");
    return walk("Refunds", "The cash refund would leave €20 for security.");
  }
  return pick(
    "voucher",
    p.id === 5
      ? "Skip the counter without a clear advantage."
      : "Use the mobile voucher to avoid a physical queue.",
  );
};
