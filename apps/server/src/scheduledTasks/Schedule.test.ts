import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";

import { isMissedFixedTimeRun, isSameSchedule, nextScheduledRunAt } from "./Schedule.ts";

describe("scheduled task schedule calculation", () => {
  it("skips to the next matching fixed-time weekday", () => {
    const next = nextScheduledRunAt(
      { type: "fixed_time", timeOfDay: "09:00", weekdays: [1, 2, 3, 4, 5] },
      DateTime.makeZonedUnsafe(
        {
          year: 2026,
          month: 7,
          day: 3,
          hour: 10,
          minute: 0,
          second: 0,
          millisecond: 0,
        },
        { timeZone: "America/Los_Angeles", adjustForTimeZone: true },
      ),
    );
    const parts = next ? DateTime.toParts(next) : null;
    expect(parts?.weekDay).toBe(1);
    expect(parts?.hour).toBe(9);
    expect(parts?.minute).toBe(0);
  });

  it("runs in the schedule's own zone across midnight and daylight saving", () => {
    const next = (timeOfDay: string, weekdays: number[], from: string) => {
      const at = nextScheduledRunAt(
        { type: "fixed_time", timeOfDay, weekdays, timezone: "America/Los_Angeles" },
        DateTime.makeZonedUnsafe(from, { timeZone: "UTC" }),
      );
      return at && DateTime.formatIso(DateTime.toUtc(at));
    };
    // Monday evening in Los Angeles is already Tuesday in UTC.
    expect(next("20:00", [1], "2026-12-28T23:00:00Z")).toBe("2026-12-29T04:00:00.000Z");
    // Clocks go forward on Sunday, March 14, 2027.
    expect(next("06:00", [1, 5], "2027-03-12T10:00:00Z")).toBe("2027-03-12T14:00:00.000Z");
    expect(next("06:00", [1, 5], "2027-03-12T15:00:00Z")).toBe("2027-03-15T13:00:00.000Z");
  });

  it("treats a changed zone as a changed schedule", () => {
    const at = { type: "fixed_time", timeOfDay: "09:00" } as const;
    expect(isSameSchedule(at, { ...at, timezone: "America/Los_Angeles" })).toBe(false);
  });

  it("compares schedules structurally", () => {
    expect(
      isSameSchedule(
        { type: "once", runAt: "2026-11-01T03:00:00-05:00" },
        { type: "once", runAt: "2026-11-01T08:00:00.000Z" },
      ),
    ).toBe(true);
    expect(
      isSameSchedule({ type: "interval", everyMs: 60_000 }, { type: "interval", everyMs: 60_000 }),
    ).toBe(true);
    expect(
      isSameSchedule({ type: "interval", everyMs: 60_000 }, { type: "interval", everyMs: 30_000 }),
    ).toBe(false);
    expect(
      isSameSchedule(
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [1, 2] },
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [1, 2] },
      ),
    ).toBe(true);
    expect(
      isSameSchedule(
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [5, 1] },
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [1, 5, 5] },
      ),
    ).toBe(true);
    expect(
      isSameSchedule(
        { type: "fixed_time", timeOfDay: "09:00" },
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [0, 1, 2, 3, 4, 5, 6] },
      ),
    ).toBe(true);
    expect(
      isSameSchedule(
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [] },
        { type: "fixed_time", timeOfDay: "09:00" },
      ),
    ).toBe(true);
    expect(
      isSameSchedule(
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [1, 2] },
        { type: "fixed_time", timeOfDay: "09:00", weekdays: [1, 3] },
      ),
    ).toBe(false);
    expect(
      isSameSchedule(
        { type: "fixed_time", timeOfDay: "09:00" },
        { type: "fixed_time", timeOfDay: "09:30" },
      ),
    ).toBe(false);
    expect(
      isSameSchedule(
        { type: "interval", everyMs: 60_000 },
        { type: "fixed_time", timeOfDay: "09:00" },
      ),
    ).toBe(false);
    expect(
      isSameSchedule(
        { type: "cron", expression: "0 6-16/2 * * 1-5", timezone: "America/Los_Angeles" },
        {
          type: "cron",
          expression: "0 6,8,10,12,14,16 * * MON-FRI",
          timezone: "America/Los_Angeles",
        },
      ),
    ).toBe(true);
    expect(
      isSameSchedule(
        { type: "cron", expression: "0 6-16/2 * * 1-5", timezone: "America/Los_Angeles" },
        { type: "cron", expression: "0 6-16/2 * * 1-5", timezone: "UTC" },
      ),
    ).toBe(false);
  });

  it("computes next runs for full 5-field cron schedules across weekdays, DST, leap years, and DOM/DOW OR", () => {
    const next = (expression: string, from: string, timezone = "America/Los_Angeles") => {
      const at = nextScheduledRunAt(
        { type: "cron", expression, timezone },
        DateTime.makeZonedUnsafe(from, { timeZone: "UTC" }),
      );
      return at && DateTime.formatIso(DateTime.toUtc(at));
    };

    // Multi-hour weekday step schedule: 06:00, 08:00, ..., 16:00 PT Mon-Fri.
    // Friday 2027-01-01 15:30 PT (23:30 UTC) -> 16:00 PT (2027-01-02 00:00 UTC).
    expect(next("0 6-16/2 * * 1-5", "2027-01-01T23:30:00Z")).toBe("2027-01-02T00:00:00.000Z");
    // Friday 2027-01-01 16:00 PT exact -> skips weekend to Monday 2027-01-04 06:00 PT (14:00 UTC).
    expect(next("0 6-16/2 * * 1-5", "2027-01-02T00:00:00Z")).toBe("2027-01-04T14:00:00.000Z");

    // DST spring-forward: Sunday 2027-03-14 02:00-02:59 PT does not exist.
    // A 02:30 daily cron skips Mar 14 and fires Mar 15 02:30 PDT (09:30 UTC).
    expect(next("30 2 * * *", "2027-03-14T09:00:00Z")).toBe("2027-03-15T09:30:00.000Z");

    // DST fall-back: Sunday 2027-11-07 01:30 PT repeats. After first 01:30 PDT (08:30 UTC),
    // a daily 01:30 cron should not double-fire at 01:30 PST (09:30 UTC); next is Nov 8 01:30 PST (09:30 UTC).
    expect(next("30 1 * * *", "2027-11-07T08:30:00Z")).toBe("2027-11-08T09:30:00.000Z");

    // Leap year Feb 29 (2028 is leap).
    expect(next("0 9 29 2 *", "2027-03-01T00:00:00Z", "UTC")).toBe("2028-02-29T09:00:00.000Z");

    // Vixie DOM + DOW OR semantics: 1st of month OR Monday.
    // 2027-01-01 is Friday (DOM=1 matches), next match is Monday 2027-01-04 (DOW=1 matches).
    expect(next("0 9 1 * 1", "2027-01-01T08:00:00Z", "UTC")).toBe("2027-01-01T09:00:00.000Z");
    expect(next("0 9 1 * 1", "2027-01-01T09:00:00Z", "UTC")).toBe("2027-01-04T09:00:00.000Z");

    // Full-range DOW (0-6) agrees with `*` and does NOT trigger Vixie OR daily firing.
    expect(next("0 9 15 * 0-6", "2027-01-01T08:00:00Z", "UTC")).toBe("2027-01-15T09:00:00.000Z");
    expect(next("0 9 1-31 * 1", "2027-01-01T08:00:00Z", "UTC")).toBe("2027-01-04T09:00:00.000Z");
  });

  it("treats missed cron runs past the grace window the same as fixed_time", () => {
    const due = DateTime.makeUnsafe("2027-01-04T14:00:00Z");
    const late = DateTime.makeUnsafe("2027-01-04T14:11:00Z");
    const ok = DateTime.makeUnsafe("2027-01-04T14:05:00Z");
    const cron = {
      type: "cron",
      expression: "0 6-16/2 * * 1-5",
      timezone: "America/Los_Angeles",
    } as const;
    expect(isMissedFixedTimeRun(cron, due, late)).toBe(true);
    expect(isMissedFixedTimeRun(cron, due, ok)).toBe(false);
  });
});
