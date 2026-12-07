import { useEffect, useMemo, useState } from "react";
import { Dial } from "./Dial";
import {
  buildPlan,
  formatDuration,
  formatTime,
  parseTime,
  planTransition,
  type Block,
  type Inputs,
} from "./plan";

const STORAGE_KEY = "shiftrest:v1";

const DEFAULTS: Inputs = {
  shiftStart: "19:00",
  shiftEnd: "07:00",
  commuteMin: 30,
  sleepHours: 8,
  prepMin: 60,
};

const PRESETS: { label: string; start: string; end: string }[] = [
  { label: "Night 19-07", start: "19:00", end: "07:00" },
  { label: "Early 05-13", start: "05:00", end: "13:00" },
  { label: "Late 14-22", start: "14:00", end: "22:00" },
  { label: "Day 09-17", start: "09:00", end: "17:00" },
];

function load(): { inputs: Inputs; twelve: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { inputs: { ...DEFAULTS, ...parsed.inputs }, twelve: Boolean(parsed.twelve) };
    }
  } catch {
    /* ignore corrupt storage */
  }
  return { inputs: DEFAULTS, twelve: false };
}

const KIND_COPY: Record<string, string> = {
  night: "Night shift",
  late: "Late shift",
  day: "Day or early shift",
};

function describe(b: Block, fmt: (m: number) => string) {
  return `${fmt(b.start)} – ${fmt(b.start + b.length)}`;
}

export default function App() {
  const initial = useMemo(load, []);
  const [inputs, setInputs] = useState<Inputs>(initial.inputs);
  const [twelve, setTwelve] = useState(initial.twelve);
  const [currentBed, setCurrentBed] = useState("23:00");
  const [now, setNow] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ inputs, twelve }));
    } catch {
      /* storage may be unavailable */
    }
  }, [inputs, twelve]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setNow(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const fmt = (m: number) => formatTime(m, twelve);
  const set = <K extends keyof Inputs>(key: K, value: Inputs[K]) => setInputs((p) => ({ ...p, [key]: value }));

  const result = useMemo(() => {
    try {
      return { plan: buildPlan(inputs) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [inputs]);

  const transition = useMemo(() => {
    if (!result.plan) return null;
    try {
      return planTransition(parseTime(currentBed), result.plan.onset);
    } catch {
      return null;
    }
  }, [currentBed, result.plan]);

  const plan = result.plan;

  return (
    <div className="page">
      <header className="masthead">
        <div>
          <p className="eyebrow">For nurses, drivers, pilots, factory and security crews</p>
          <h1>ShiftRest</h1>
          <p className="lede">
            Tell it your shift. Get a sleep, light and caffeine routine built around it, plus a day-by-day way to switch
            between schedules without feeling wrecked.
          </p>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={twelve} onChange={(e) => setTwelve(e.target.checked)} />
          <span>12-hour clock</span>
        </label>
      </header>

      <main className="grid">
        <section className="panel inputs" aria-labelledby="your-shift">
          <h2 id="your-shift">Your shift</h2>

          <div className="chips" role="group" aria-label="Quick presets">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className={inputs.shiftStart === p.start && inputs.shiftEnd === p.end ? "chip on" : "chip"}
                onClick={() => setInputs((v) => ({ ...v, shiftStart: p.start, shiftEnd: p.end }))}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="row">
            <label>
              Starts
              <input type="time" value={inputs.shiftStart} onChange={(e) => set("shiftStart", e.target.value)} />
            </label>
            <label>
              Ends
              <input type="time" value={inputs.shiftEnd} onChange={(e) => set("shiftEnd", e.target.value)} />
            </label>
          </div>

          <label>
            Commute, one way: <b>{inputs.commuteMin} min</b>
            <input
              type="range"
              min={0}
              max={180}
              step={5}
              value={inputs.commuteMin}
              onChange={(e) => set("commuteMin", Number(e.target.value))}
            />
          </label>
          <label>
            Sleep you need: <b>{inputs.sleepHours} h</b>
            <input
              type="range"
              min={5}
              max={10}
              step={0.5}
              value={inputs.sleepHours}
              onChange={(e) => set("sleepHours", Number(e.target.value))}
            />
          </label>
          <label>
            Getting ready after you wake: <b>{inputs.prepMin} min</b>
            <input
              type="range"
              min={15}
              max={180}
              step={5}
              value={inputs.prepMin}
              onChange={(e) => set("prepMin", Number(e.target.value))}
            />
          </label>
        </section>

        <section className="panel plan" aria-live="polite">
          {result.error && <p className="error">{result.error}</p>}
          {plan && (
            <>
              <div className="plan-head">
                <h2>{KIND_COPY[plan.kind]}</h2>
                <p className="muted">
                  Bed at <b>{fmt(plan.onset)}</b>, up at <b>{fmt(plan.wake)}</b>
                </p>
              </div>
              <Dial blocks={plan.blocks} now={now} />
              <ul className="legend">
                <li><i className="sw seg-shift" /> Work and commute</li>
                <li><i className="sw seg-sleep" /> Sleep</li>
                <li><i className="sw seg-nap" /> Nap</li>
                <li><i className="sw seg-caffeine" /> Caffeine OK</li>
                <li><i className="sw seg-bright" /> Seek light</li>
                <li><i className="sw seg-dim" /> Dim light</li>
              </ul>
            </>
          )}
        </section>

        {plan && (
          <section className="panel routine" aria-labelledby="routine">
            <h2 id="routine">Your routine</h2>
            <dl>
              {plan.blocks
                .filter((b) => b.kind !== "commute" && b.kind !== "shift")
                .map((b, i) => (
                  <div key={`${b.kind}-${i}`} className={`item item-${b.kind}`}>
                    <dt>{b.label}</dt>
                    <dd>
                      {describe(b, fmt)} <span className="muted">· {formatDuration(b.length)}</span>
                    </dd>
                  </div>
                ))}
            </dl>
            {plan.warnings.map((w) => (
              <p key={w} className="warn">{w}</p>
            ))}
            <ul className="tips">
              {plan.kind === "night" && (
                <>
                  <li>Wear dark sunglasses on the way home so your body clock does not read it as morning.</li>
                  <li>Keep the bedroom dark and cool. Blackout curtains or a sleep mask make a real difference.</li>
                  <li>Eat your main meal before the shift and keep it light after midnight.</li>
                  <li>Keep sleep and wake times similar on days off, within about two hours, if you can.</li>
                </>
              )}
              {plan.kind === "late" && (
                <>
                  <li>Get daylight in the morning, then use the time before work for exercise.</li>
                  <li>Lower the lights and screens for the last stretch of the shift and the ride home.</li>
                </>
              )}
              {plan.kind === "day" && (
                <>
                  <li>Step outside within an hour of waking. Daylight is the strongest cue for your body clock.</li>
                  <li>Stop caffeine about six hours before bed and dim the lights two hours before.</li>
                </>
              )}
            </ul>
          </section>
        )}

        {plan && transition && (
          <section className="panel transition" aria-labelledby="switch">
            <h2 id="switch">Switching onto this schedule</h2>
            <label className="inline">
              Your usual bedtime now
              <input type="time" value={currentBed} onChange={(e) => setCurrentBed(e.target.value)} />
            </label>
            {transition.direction === "none" ? (
              <p className="muted">Your usual bedtime already matches this plan.</p>
            ) : (
              <>
                <p className="muted">
                  Move bedtime {transition.direction} in small steps
                  {transition.direction === "later" ? " (up to 90 min a day)" : " (up to 60 min a day)"}. Bright light after
                  waking and dim light before bed speed it up.
                </p>
                <ol className="steps">
                  {transition.days.map((d) => (
                    <li key={d.day}>
                      <span className="day">{d.day === 0 ? "Today" : `Day ${d.day}`}</span>
                      <span className="time">{fmt(d.bedtime)}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
        )}
      </main>

      <footer>
        <p>
          General wellness guidance based on common sleep-science recommendations, not medical advice. If you have
          trouble staying awake at work or while driving, or a sleep disorder, speak to a doctor. Everything runs in
          your browser and nothing is sent anywhere.
        </p>
      </footer>
    </div>
  );
}
