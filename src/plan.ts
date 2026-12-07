/**
 * Schedule maths for ShiftRest.
 *
 * All times are minutes since midnight (0-1439). A span may wrap past midnight,
 * so every span is stored as { start, length } rather than { start, end }.
 */

export const DAY = 1440;

export type ShiftKind = "night" | "late" | "day";
export type BlockKind = "shift" | "commute" | "sleep" | "nap" | "caffeine" | "bright" | "dim";

export interface Inputs {
  shiftStart: string; // "HH:MM"
  shiftEnd: string;
  commuteMin: number; // one way
  sleepHours: number; // target total sleep per 24h
  prepMin: number; // time needed to get ready after waking
}

export interface Block {
  kind: BlockKind;
  start: number;
  length: number;
  label: string;
}

export interface Plan {
  kind: ShiftKind;
  blocks: Block[];
  onset: number;
  wake: number;
  coreSleepMin: number;
  warnings: string[];
}

export const mod = (n: number) => ((n % DAY) + DAY) % DAY;

/** Minutes you have to travel forward from a to reach b (0 when equal). */
export const forward = (a: number, b: number) => mod(b - a);

export function parseTime(t: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) throw new Error(`Invalid time "${t}"`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`Invalid time "${t}"`);
  return h * 60 + min;
}

export function formatTime(minutes: number, twelveHour = false): string {
  const m = mod(Math.round(minutes));
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  if (!twelveHour) return `${String(h).padStart(2, "0")}:${mm}`;
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm} ${suffix}`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/** Minutes of overlap between a wrapping span and the 23:00-06:00 biological night. */
function overlapWithNight(start: number, length: number): number {
  let total = 0;
  for (let i = 0; i < length; i += 5) {
    const t = mod(start + i);
    if (t >= 23 * 60 || t < 6 * 60) total += 5;
  }
  return total;
}

export function classifyShift(start: number, length: number): ShiftKind {
  if (overlapWithNight(start, length) >= 180) return "night";
  if (start >= 12 * 60) return "late";
  return "day";
}

export function buildPlan(input: Inputs): Plan {
  const start = parseTime(input.shiftStart);
  const end = parseTime(input.shiftEnd);
  let length = forward(start, end);
  if (length === 0) length = DAY; // identical times: treat as a 24h shift
  const warnings: string[] = [];

  if (length > 14 * 60) {
    warnings.push("Shifts over 14 hours are hard to plan sleep around safely. Treat this plan as a rough guide only.");
  }

  const kind = classifyShift(start, length);
  const commute = Math.max(0, input.commuteMin);
  const prep = Math.max(0, input.prepMin);
  const sleepMin = Math.round(input.sleepHours * 60);
  const leaveHome = mod(start - commute);
  const getBackHome = mod(end + commute);

  const blocks: Block[] = [];
  blocks.push({ kind: "shift", start, length, label: "Shift" });
  if (commute > 0) {
    blocks.push({ kind: "commute", start: leaveHome, length: commute, label: "Commute in" });
    blocks.push({ kind: "commute", start: end, length: commute, label: "Commute home" });
  }

  let onset: number;
  let wake: number; // wake-up that precedes the shift
  let coreSleepMin = sleepMin;

  if (kind === "night") {
    // Sleep soon after getting home, then top up with a nap before leaving.
    onset = mod(getBackHome + 30);
    const latestWake = mod(leaveHome - prep - 90); // leave room for a nap + getting ready
    const available = forward(onset, latestWake);
    coreSleepMin = Math.min(sleepMin, available);

    if (coreSleepMin < 4 * 60) {
      warnings.push(
        "There is under 4 hours between getting home and needing to get ready. Consider a longer wind-down gap, or a shorter commute buffer.",
      );
    }

    const coreWake = mod(onset + coreSleepMin);
    blocks.push({ kind: "sleep", start: onset, length: coreSleepMin, label: "Core sleep" });

    const napNeeded = Math.min(90, sleepMin - coreSleepMin);
    if (napNeeded >= 20) {
      const napEnd = mod(leaveHome - prep);
      const napStart = mod(napEnd - napNeeded);
      if (forward(coreWake, napStart) >= 45 && forward(coreWake, napStart) < DAY / 2) {
        blocks.push({ kind: "nap", start: napStart, length: napNeeded, label: "Pre-shift nap" });
        wake = napEnd;
      } else {
        wake = coreWake;
      }
    } else {
      wake = coreWake;
    }
  } else if (kind === "late") {
    onset = mod(getBackHome + 45);
    wake = mod(onset + sleepMin);
    blocks.push({ kind: "sleep", start: onset, length: sleepMin, label: "Sleep" });
    if (forward(wake, leaveHome) < prep + 60) {
      warnings.push("You would wake up very close to leaving for work. Try a shorter sleep target or less prep time.");
    }
  } else {
    wake = mod(leaveHome - prep);
    onset = mod(wake - sleepMin);
    blocks.push({ kind: "sleep", start: onset, length: sleepMin, label: "Sleep" });
    if (forward(getBackHome, onset) < 120 && forward(getBackHome, onset) !== 0) {
      warnings.push("You would need to be in bed within 2 hours of getting home. Consider a shorter sleep target.");
    }
  }

  // Caffeine: from one hour after waking until 6 hours before the next bedtime.
  const caffStart = mod(wake + 60);
  const nextOnset = caffStart + forward(caffStart, onset);
  const caffLen = Math.max(0, nextOnset - 6 * 60 - caffStart);
  if (caffLen >= 60) {
    blocks.push({ kind: "caffeine", start: caffStart, length: caffLen, label: "Caffeine window" });
  }

  // Light: bright light helps you stay alert and anchors your body clock; dim light helps sleep.
  if (kind === "night") {
    const brightLen = Math.min(length / 2, 5 * 60);
    blocks.push({ kind: "bright", start, length: brightLen, label: "Bright light at work" });
    blocks.push({
      kind: "dim",
      start: mod(end - 60),
      length: forward(mod(end - 60), onset),
      label: "Dim light, sunglasses on the way home",
    });
  } else {
    blocks.push({ kind: "bright", start: wake, length: 90, label: "Daylight after waking" });
    const dimStart = mod(onset - 120);
    blocks.push({ kind: "dim", start: dimStart, length: 120, label: "Wind down, dim lights" });
  }

  return { kind, blocks, onset, wake, coreSleepMin, warnings };
}

export interface TransitionDay {
  day: number;
  bedtime: number;
}

/**
 * Gradually move bedtime from `current` to `target`.
 * Delaying is easier than advancing, so it runs at a faster pace.
 */
export function planTransition(current: number, target: number): { direction: "later" | "earlier" | "none"; days: TransitionDay[] } {
  const diff = ((target - current + 720 + DAY) % DAY) - 720; // -720..719
  if (diff === 0) return { direction: "none", days: [{ day: 0, bedtime: mod(current) }] };

  const direction = diff > 0 ? "later" : "earlier";
  const step = direction === "later" ? 90 : 60;
  const days: TransitionDay[] = [{ day: 0, bedtime: mod(current) }];
  let remaining = Math.abs(diff);
  let t = current;
  let day = 0;
  while (remaining > 0) {
    const move = Math.min(step, remaining);
    t += direction === "later" ? move : -move;
    remaining -= move;
    day += 1;
    days.push({ day, bedtime: mod(t) });
  }
  return { direction, days };
}
