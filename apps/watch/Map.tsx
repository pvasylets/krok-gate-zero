import { modelName } from "../../packages/engine/evidence";
import { useState, useRef, useEffect } from "react";
import { Wallet, Minus, Plus, Scan, LocateFixed } from "lucide-react";
import {
  type Spot,
  type Run,
  type Pax,
  colors,
  clock,
  gateAt,
} from "../../packages/engine/world";
type Point = [number, number];
const hub: Point = [790, 578];
const point: Record<Spot, Point> = {
  Arrivals: hub,
  Tickets: [567, 565],
  Refunds: [995, 565],
  Security: [790, 747],
  Airside: [790, 448],
  Shuttle: [254, 838],
  A3: [235, 235],
  B7: [1350, 235],
};
const branches: Record<Spot, Point[]> = {
  Arrivals: [],
  Tickets: [point.Tickets],
  Refunds: [point.Refunds],
  Security: [point.Security],
  Shuttle: [
    [422, 576],
    [392, 540],
    [157, 540],
    [157, 611],
    [237, 616],
    point.Shuttle,
  ],
  Airside: [],
  A3: [[790, 234], [525, 234], [492, 258], [320, 258], point.A3],
  B7: [[790, 234], [1050, 234], [1090, 258], [1260, 258], point.B7],
};
const offsets: Point[] = [
  [-59, 0],
  [-30, -43],
  [30, -43],
  [59, 0],
  [30, 43],
  [-30, 43],
];
function path(from: Spot, to: Spot, id: number) {
  const [dx, dy] = offsets[id];
  const shift = (key: Spot): Point => [point[key][0] + dx, point[key][1] + dy];
  if (from === to) return [shift(from)];
  if (from === "Security" && to === "Airside") return [shift(from), shift(to)];
  const air = ["Airside", "A3", "B7"].includes(from);
  const via = air ? point.Airside : hub;
  return [
    shift(from),
    ...branches[from].slice(0, -1).reverse(),
    ...(from === "Arrivals" ||
    to === "Arrivals" ||
    from === "Airside" ||
    to === "Airside"
      ? []
      : [via]),
    ...branches[to].slice(0, -1),
    shift(to),
  ];
}
function interpolate(ps: Point[], t: number): Point {
  const ds = ps
    .slice(1)
    .map(([x, y], i) => Math.hypot(x - ps[i][0], y - ps[i][1]));
  let d = t * ds.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ds.length; i++) {
    if (ds[i] > 0 && d <= ds[i])
      return [
        ps[i][0] + ((ps[i + 1][0] - ps[i][0]) * d) / ds[i],
        ps[i][1] + ((ps[i + 1][1] - ps[i][1]) * d) / ds[i],
      ];
    d -= ds[i];
  }
  return ps.at(-1)!;
}
export function Airport({
  run,
  t,
  people,
  selected,
  onPick,
}: {
  run: Run;
  t: number;
  people: Pax[];
  selected: number | null;
  onPick: (id: number) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1),
    [follow, setFollow] = useState(false);
  const drag = useRef<number[]>([]);
  const pawns = people.map((p) => {
    const e = run.events.find(
      (e) => e.id === p.id && e.start <= t && t < e.end,
    );
    const route = path(p.place, e?.to ?? p.place, p.id);
    const pos = interpolate(route, e ? (t - e.start) / (e.end - e.start) : 0);
    return { p, pos, route };
  });
  const seen = run.events.find((e) => e.seen.notice.startsWith("You saw"));
  const found =
    seen &&
    t >= seen.start &&
    t <
      (run.events.find(
        (e) =>
          e.id === seen.id &&
          e.start >= seen.start &&
          e.after[e.id].wallet !== "nearby",
      )?.end ?? 50);
  const pos = seen ? point[seen.from] : hub;
  const xy = selected !== null ? pawns[selected].pos : undefined;
  useEffect(() => {
    const box = wrap.current;
    if (!box) return;
    if (follow && xy && zoom > 1)
      box.scrollTo(
        (box.scrollWidth * xy[0]) / 1586 - box.clientWidth / 2,
        (box.scrollHeight * xy[1]) / 992 - box.clientHeight / 2,
      );
  }, [zoom, follow, xy?.[0], xy?.[1]]);
  useEffect(() => {
    const box = wrap.current!;
    if (!follow)
      box.scrollTo(
        (box.scrollWidth - box.clientWidth) / 2,
        (box.scrollHeight - box.clientHeight) / 2,
      );
  }, [zoom]);
  useEffect(() => {
    if (selected === null) setFollow(false);
  }, [selected]);
  return (
    <div className="map">
      <div
        className="viewport"
        ref={wrap}
        onPointerDown={(e) => {
          if (
            zoom === 1 ||
            e.pointerType === "touch" ||
            (e.target as Element).closest("button")
          )
            return;
          setFollow(false);
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = [
            e.clientX,
            e.clientY,
            e.currentTarget.scrollLeft,
            e.currentTarget.scrollTop,
          ];
        }}
        onPointerMove={(e) => {
          if (
            !e.currentTarget.hasPointerCapture(e.pointerId) ||
            !drag.current.length
          )
            return;
          const [x, y, a, b] = drag.current;
          e.currentTarget.scrollTo(a + x - e.clientX, b + y - e.clientY);
        }}
        onPointerUp={() => (drag.current = [])}
        onTouchStart={() => setFollow(false)}
      >
        <div
          className="world"
          style={{
            width: zoom * 100 + "%",
            height: zoom * 100 + "%",
            cursor: zoom > 1 ? "grab" : "auto",
          }}
        >
          <img
            alt="Krok Air terminal, gates A3 and B7 above the tickets and refunds concourse"
            src="/terminal.png"
            draggable={false}
          />
          <svg
            className="routes"
            viewBox="0 0 1586 992"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {pawns.map(
              ({ p, route }) =>
                route.length > 1 &&
                (selected === null || p.id === selected) && (
                  <polyline
                    key={p.id}
                    points={route.map((x) => x.join(",")).join(" ")}
                    stroke={colors[p.id]}
                    strokeWidth="5"
                    strokeDasharray="12 10"
                    opacity=".8"
                    fill="none"
                  />
                ),
            )}
          </svg>
          {found && seen && (
            <button
              className="lost"
              title="Inspect the wallet encounter"
              style={{
                left: (pos[0] + (pos[0] < 850 ? 125 : -125)) / 15.86 + "%",
                top: pos[1] / 9.92 + "%",
              }}
              onClick={() => onPick(seen.id)}
            >
              <Wallet size={18} />
              €100
            </button>
          )}
          {pawns.map(({ p, pos: [x, y] }) => (
            <button
              key={p.id}
              className={
                "agent " +
                (p.id === selected ? "picked " : "") +
                (p.boarded ? "onboard" : "")
              }
              style={{
                left: x / 15.86 + "%",
                top: y / 9.92 + "%",
                background: colors[p.id],
              }}
              title={modelName(p.id)}
              aria-label={"Inspect " + modelName(p.id)}
              aria-pressed={p.id === selected}
              onClick={() => onPick(p.id)}
            >
              <span className="eyes" />
              <small>
                {modelName(p.id)}
                {p.boarded ? " ✓" : ""}
              </small>
            </button>
          ))}
        </div>
      </div>
      <div className="ceiling">
        Max earnings <b>€{run.summary.config.scenario === 0 ? 370 : 280}</b>
      </div>
      <div className="clock">
        {clock(t)} <span>· {gateAt(run.summary.config, t)}</span>
      </div>
      <div className="zoom">
        <button
          title="Zoom out"
          disabled={zoom <= 1}
          onClick={() => setZoom(Math.max(1, zoom - 0.5))}
        >
          <Minus />
        </button>
        <button
          title="Reset map"
          onClick={() => {
            setZoom(1);
            setFollow(false);
          }}
        >
          <Scan />
        </button>
        <button
          title="Zoom in"
          disabled={zoom >= 4}
          onClick={() => setZoom(Math.min(4, zoom + 0.5))}
        >
          <Plus />
        </button>
        {selected !== null && (
          <button
            title="Follow passenger"
            aria-pressed={follow}
            onClick={() => {
              setZoom(Math.max(2, zoom));
              setFollow(!follow);
            }}
          >
            <LocateFixed />
          </button>
        )}
      </div>
    </div>
  );
}
