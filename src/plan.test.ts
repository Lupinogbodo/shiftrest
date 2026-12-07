import { describe, expect, it } from "vitest";
import { buildPlan, classifyShift, formatTime, parseTime, planTransition } from "./plan";

const base = { commuteMin: 30, sleepHours: 8, prepMin: 60 };

describe("time helpers", () => {
  it("parses and formats", () => {
    expect(parseTime("07:30")).toBe(450);
    expect(formatTime(450)).toBe("07:30");
    expect(formatTime(450, true)).toBe("7:30 am");
    expect(formatTime(0, true)).toBe("12:00 am");
    expect(formatTime(-60)).toBe("23:00");
  });
  it("rejects bad input", () => {
    expect(() => parseTime("25:00")).toThrow();
    expect(() => parseTime("abc")).toThrow();
  });
});

describe("classifyShift", () => {
  it("detects night, late and day shifts", () => {
    expect(classifyShift(parseTime("19:00"), 720)).toBe("night");
    expect(classifyShift(parseTime("14:00"), 480)).toBe("late");
    expect(classifyShift(parseTime("08:00"), 540)).toBe("day");
  });
});

describe("buildPlan", () => {
  it("plans day shift sleep backwards from the commute", () => {
    const p = buildPlan({ ...base, shiftStart: "09:00", shiftEnd: "17:00" });
    expect(p.kind).toBe("day");
    expect(p.wake).toBe(parseTime("07:30")); // 09:00 - 30 commute - 60 prep
    expect(p.onset).toBe(parseTime("23:30"));
  });

  it("sleeps soon after a night shift and keeps sleep before pre-shift prep", () => {
    const p = buildPlan({ ...base, shiftStart: "19:00", shiftEnd: "07:00" });
    expect(p.kind).toBe("night");
    expect(p.onset).toBe(parseTime("08:00"));
    expect(p.coreSleepMin).toBe(480);
    expect(p.blocks.some((b) => b.kind === "caffeine")).toBe(true);
  });

  it("adds a nap when the day is too short for a full core sleep", () => {
    const p = buildPlan({ ...base, commuteMin: 90, shiftStart: "20:00", shiftEnd: "10:00" });
    expect(p.kind).toBe("night");
    expect(p.coreSleepMin).toBeLessThan(480);
  });

  it("warns when there is hardly any time to sleep", () => {
    const p = buildPlan({ ...base, commuteMin: 150, prepMin: 120, shiftStart: "18:00", shiftEnd: "08:00" });
    expect(p.warnings.length).toBeGreaterThan(0);
  });

  it("never lets the caffeine window run into bedtime", () => {
    const p = buildPlan({ ...base, shiftStart: "22:00", shiftEnd: "06:00" });
    const c = p.blocks.find((b) => b.kind === "caffeine");
    expect(c).toBeDefined();
    const cutoff = (c!.start + c!.length) % 1440;
    const gap = (p.onset - cutoff + 1440) % 1440;
    expect(gap).toBeGreaterThanOrEqual(360);
  });
});

describe("planTransition", () => {
  it("delays at 90 min a day", () => {
    const t = planTransition(parseTime("23:00"), parseTime("04:00"));
    expect(t.direction).toBe("later");
    expect(t.days.map((d) => d.bedtime)).toEqual([
      parseTime("23:00"),
      parseTime("00:30"),
      parseTime("02:00"),
      parseTime("03:30"),
      parseTime("04:00"),
    ]);
  });
  it("advances at 60 min a day", () => {
    const t = planTransition(parseTime("08:00"), parseTime("06:00"));
    expect(t.direction).toBe("earlier");
    expect(t.days).toHaveLength(3);
  });
  it("handles no change", () => {
    expect(planTransition(600, 600).direction).toBe("none");
  });
});
