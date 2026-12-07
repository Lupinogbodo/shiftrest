import { DAY, type Block, type BlockKind } from "./plan";

const SIZE = 360;
const C = SIZE / 2;

const RINGS: { kinds: BlockKind[]; r: number; w: number; name: string }[] = [
  { kinds: ["shift", "commute"], r: 152, w: 20, name: "Work" },
  { kinds: ["sleep", "nap"], r: 126, w: 20, name: "Sleep" },
  { kinds: ["caffeine"], r: 100, w: 14, name: "Caffeine" },
  { kinds: ["bright", "dim"], r: 78, w: 14, name: "Light" },
];

const angle = (m: number) => (m / DAY) * Math.PI * 2 - Math.PI / 2;

function arc(r: number, start: number, length: number) {
  const len = Math.min(length, DAY - 0.01);
  const a0 = angle(start);
  const a1 = angle(start + len);
  const large = len > DAY / 2 ? 1 : 0;
  const x0 = C + r * Math.cos(a0);
  const y0 = C + r * Math.sin(a0);
  const x1 = C + r * Math.cos(a1);
  const y1 = C + r * Math.sin(a1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function Dial({ blocks, now }: { blocks: Block[]; now: number }) {
  const hours = [0, 3, 6, 9, 12, 15, 18, 21];
  const nowA = angle(now);
  return (
    <svg viewBox={`-24 -24 ${SIZE + 48} ${SIZE + 48}`} role="img" aria-label="24 hour plan dial" className="dial">
      <circle cx={C} cy={C} r={170} className="dial-face" />
      {RINGS.map((ring) => (
        <circle key={ring.name} cx={C} cy={C} r={ring.r} className="dial-track" strokeWidth={ring.w} />
      ))}
      {RINGS.map((ring) =>
        blocks
          .filter((b) => ring.kinds.includes(b.kind))
          .map((b, i) => (
            <path
              key={`${ring.name}-${b.kind}-${i}`}
              d={arc(ring.r, b.start, b.length)}
              className={`seg seg-${b.kind}`}
              strokeWidth={ring.w}
              fill="none"
            >
              <title>{b.label}</title>
            </path>
          )),
      )}
      {hours.map((h) => {
        const a = angle(h * 60);
        const x = C + 178 * Math.cos(a);
        const y = C + 178 * Math.sin(a);
        return (
          <text key={h} x={x} y={y} className="dial-label" textAnchor="middle" dominantBaseline="middle">
            {String(h).padStart(2, "0")}
          </text>
        );
      })}
      <line
        x1={C + 60 * Math.cos(nowA)}
        y1={C + 60 * Math.sin(nowA)}
        x2={C + 166 * Math.cos(nowA)}
        y2={C + 166 * Math.sin(nowA)}
        className="dial-now"
      />
      <circle cx={C} cy={C} r={4} className="dial-hub" />
    </svg>
  );
}
