import { describe, expect, it } from "vite-plus/test";

import {
  isSameCronExpression,
  isValidCronExpression,
  normalizeCronExpression,
  parseCronExpression,
} from "./cron.ts";

describe("cron expression parsing", () => {
  it("parses standard 5-field expressions with wildcards, lists, ranges, steps, and names", () => {
    expect(parseCronExpression("0 6-16/2 * * 1-5")).toEqual({
      minutes: [0],
      hours: [6, 8, 10, 12, 14, 16],
      daysOfMonth: Array.from({ length: 31 }, (_, i) => i + 1),
      months: Array.from({ length: 12 }, (_, i) => i + 1),
      daysOfWeek: [1, 2, 3, 4, 5],
      dayOfMonthRestricted: false,
      dayOfWeekRestricted: true,
    });

    expect(parseCronExpression("*/15 8,11,14,17 1,15 JAN-MAR MON-FRI")).toEqual({
      minutes: [0, 15, 30, 45],
      hours: [8, 11, 14, 17],
      daysOfMonth: [1, 15],
      months: [1, 2, 3],
      daysOfWeek: [1, 2, 3, 4, 5],
      dayOfMonthRestricted: true,
      dayOfWeekRestricted: true,
    });

    // Supports value/step syntax, day 7 as Sunday, and 5-7 ranges ending on Sunday.
    expect(parseCronExpression("5/20 9 * * 5-7")).toEqual({
      minutes: [5, 25, 45],
      hours: [9],
      daysOfMonth: Array.from({ length: 31 }, (_, i) => i + 1),
      months: Array.from({ length: 12 }, (_, i) => i + 1),
      daysOfWeek: [0, 5, 6],
      dayOfMonthRestricted: false,
      dayOfWeekRestricted: true,
    });

    // Feb 29 is valid on leap years.
    expect(isValidCronExpression("0 0 29 2 *")).toBe(true);
    // Feb 30 with weekday wildcard (or full 0-6 weekday span) can never match any date.
    expect(isValidCronExpression("0 0 30 2 *")).toBe(false);
    expect(isValidCronExpression("0 0 30 2 0-6")).toBe(false);
    // Apr 31 with weekday wildcard can never match any date.
    expect(isValidCronExpression("0 0 31 4 *")).toBe(false);
    // Feb 30 WITH restricted weekday still matches Mondays in February under Vixie OR semantics.
    expect(isValidCronExpression("0 0 30 2 1")).toBe(true);
    // Expressions exceeding the 200-char schema limit are rejected everywhere.
    expect(isValidCronExpression(`${Array(100).fill("0").join(",")} * * * *`)).toBe(false);
    // Full-range day fields (0-6, 1-31) are treated as unrestricted consistently.
    expect(parseCronExpression("0 9 15 * 0-6")?.dayOfWeekRestricted).toBe(false);
    expect(parseCronExpression("0 9 1-31 * 1")?.dayOfMonthRestricted).toBe(false);
  });

  it.each([
    "",
    "   ",
    "0 9 * *",
    "0 9 * * * *",
    "60 9 * * *",
    "0 24 * * *",
    "0 9 0 * *",
    "0 9 32 * *",
    "0 9 * 0 *",
    "0 9 * 13 *",
    "0 9 * * 8",
    "0 9 * * 5-1",
    "*/0 * * * *",
    "*/-5 * * * *",
    "1-2-3 * * * *",
    "0, * * * *",
    ",0 * * * *",
    "0 9 * FOO *",
    "0 9 * * BAR",
    "@daily",
  ])("rejects invalid cron expression %j", (expr) => {
    expect(parseCronExpression(expr)).toBeNull();
    expect(isValidCronExpression(expr)).toBe(false);
  });

  it("normalizes whitespace and compares cron expressions semantically", () => {
    expect(normalizeCronExpression("  0   6-16/2\t*\n*  1-5 ")).toBe("0 6-16/2 * * 1-5");
    expect(isSameCronExpression("0 6-16/2 * * 1-5", "0 6,8,10,12,14,16 * * MON-FRI")).toBe(true);
    expect(isSameCronExpression("0 0 * * 7", "0 0 * * 0")).toBe(true);
    expect(isSameCronExpression("0 0 * * SUN", "0 0 * * 0")).toBe(true);
    expect(isSameCronExpression("0 0 * * 0-6", "0 0 * * *")).toBe(true);
    expect(isSameCronExpression("0 0 1 * 1", "0 0 1 * *")).toBe(false);
    expect(isSameCronExpression("0 8,12 * * 1-5", "0 8,13 * * 1-5")).toBe(false);
  });
});
