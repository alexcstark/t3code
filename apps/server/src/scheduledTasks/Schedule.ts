import {
  isSameCronExpression,
  MIN_SCHEDULED_TASK_INTERVAL_MS,
  parseCronExpression,
  type ScheduledTaskSchedule,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";

const MINUTE_MS = 60_000;
const CRON_MAX_SEARCH_YEARS = 8;

export function parseTimeOfDay(value: string): { hour: number; minute: number } | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function daysInMonth(year: number, month: number): number {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
}

/** Gregorian weekday (0 = Sunday .. 6 = Saturday) without constructing Date. */
function dayOfWeek(year: number, month: number, day: number): number {
  const offsets = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4] as const;
  const y = month < 3 ? year - 1 : year;
  return (
    (y +
      Math.floor(y / 4) -
      Math.floor(y / 100) +
      Math.floor(y / 400) +
      offsets[month - 1]! +
      day) %
    7
  );
}

function nextCronRunAt(
  expression: string,
  timezone: string | undefined,
  from: DateTime.DateTime,
): DateTime.DateTime | null {
  const parsed = parseCronExpression(expression);
  if (parsed === null) return null;

  const fromEpochMs = DateTime.toEpochMillis(from);
  const start =
    timezone === undefined ? from : DateTime.makeZonedUnsafe(from, { timeZone: timezone });
  const startParts = DateTime.toParts(start);
  const domSet = new Set(parsed.daysOfMonth);
  const dowSet = new Set(parsed.daysOfWeek);

  const makeCandidate = (
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
  ): DateTime.DateTime => {
    const parts = { year, month, day, hour, minute, second: 0, millisecond: 0 };
    if (DateTime.isZoned(start)) {
      return DateTime.makeZonedUnsafe(parts, {
        timeZone: start.zone,
        adjustForTimeZone: true,
      });
    }
    return DateTime.makeUnsafe(parts);
  };

  for (let year = startParts.year; year <= startParts.year + CRON_MAX_SEARCH_YEARS; year += 1) {
    for (const month of parsed.months) {
      if (year === startParts.year && month < startParts.month) continue;
      const maxDay = daysInMonth(year, month);
      const firstDay = year === startParts.year && month === startParts.month ? startParts.day : 1;
      for (let day = firstDay; day <= maxDay; day += 1) {
        const dow = dayOfWeek(year, month, day);
        const domMatches = domSet.has(day);
        const dowMatches = dowSet.has(dow);
        const dayMatches =
          parsed.dayOfMonthRestricted && parsed.dayOfWeekRestricted
            ? domMatches || dowMatches
            : domMatches && dowMatches;
        if (!dayMatches) continue;

        for (const hour of parsed.hours) {
          for (const minute of parsed.minutes) {
            const candidate = makeCandidate(year, month, day, hour, minute);
            if (DateTime.toEpochMillis(candidate) <= fromEpochMs) continue;
            // Skip nonexistent wall-clock times shifted by DST spring-forward.
            const actual = DateTime.toParts(candidate);
            if (
              actual.year !== year ||
              actual.month !== month ||
              actual.day !== day ||
              actual.hour !== hour ||
              actual.minute !== minute
            ) {
              continue;
            }
            return candidate;
          }
        }
      }
    }
  }
  return null;
}

export function nextScheduledRunAt(
  schedule: ScheduledTaskSchedule,
  from: DateTime.DateTime,
): DateTime.DateTime | null {
  if (schedule.type === "webhook") return null;
  if (schedule.type === "once") {
    const runAt = DateTime.make(schedule.runAt);
    return Option.isSome(runAt) &&
      DateTime.toEpochMillis(runAt.value) > DateTime.toEpochMillis(from)
      ? runAt.value
      : null;
  }
  if (schedule.type === "interval") {
    // Intervals advance elapsed time, including across daylight-saving changes.
    return DateTime.addDuration(from, Math.max(schedule.everyMs, MIN_SCHEDULED_TASK_INTERVAL_MS));
  }
  if (schedule.type === "cron") {
    return nextCronRunAt(schedule.expression, schedule.timezone, from);
  }

  const time = parseTimeOfDay(schedule.timeOfDay);
  if (time === null) return null;
  const weekdays =
    schedule.weekdays && schedule.weekdays.length > 0 ? new Set(schedule.weekdays) : null;
  const start =
    schedule.timezone === undefined
      ? from
      : DateTime.makeZonedUnsafe(from, { timeZone: schedule.timezone });
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = DateTime.setParts(DateTime.add(start, { days: offset }), {
      hour: time.hour,
      minute: time.minute,
      second: 0,
      millisecond: 0,
    });
    if (DateTime.toEpochMillis(candidate) <= DateTime.toEpochMillis(from)) continue;
    if (weekdays !== null && !weekdays.has(DateTime.toParts(candidate).weekDay)) continue;
    return candidate;
  }
  return null;
}

function weekdayKey(weekdays: ReadonlyArray<number> | undefined): string {
  const unique = [...new Set(weekdays ?? [])].toSorted((x, y) => x - y);
  if (unique.length === 0 || unique.length === 7) return "daily";
  return unique.join(",");
}

export function isSameSchedule(a: ScheduledTaskSchedule, b: ScheduledTaskSchedule): boolean {
  if (a.type === "interval") {
    return b.type === "interval" && a.everyMs === b.everyMs;
  }
  if (a.type === "webhook") return b.type === "webhook";
  if (a.type === "once") return b.type === "once" && Date.parse(a.runAt) === Date.parse(b.runAt);
  if (a.type === "cron") {
    return (
      b.type === "cron" &&
      a.timezone === b.timezone &&
      isSameCronExpression(a.expression, b.expression)
    );
  }
  if (b.type !== "fixed_time") return false;
  // Compare parsed times so padded-hour edits do not reschedule pending runs.
  const aTime = parseTimeOfDay(a.timeOfDay);
  const bTime = parseTimeOfDay(b.timeOfDay);
  return (
    aTime !== null &&
    bTime !== null &&
    aTime.hour === bTime.hour &&
    aTime.minute === bTime.minute &&
    a.timezone === b.timezone &&
    weekdayKey(a.weekdays) === weekdayKey(b.weekdays)
  );
}

const MISSED_FIXED_TIME_GRACE_MS = 10 * MINUTE_MS;

export function isMissedFixedTimeRun(
  schedule: ScheduledTaskSchedule,
  dueAt: DateTime.DateTime,
  now: DateTime.DateTime,
): boolean {
  if (schedule.type !== "fixed_time" && schedule.type !== "cron") return false;
  return DateTime.toEpochMillis(now) - DateTime.toEpochMillis(dueAt) > MISSED_FIXED_TIME_GRACE_MS;
}
