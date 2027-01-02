import * as Schema from "effect/Schema";

import { TrimmedNonEmptyString } from "./baseSchemas.ts";

export interface ParsedCronSchedule {
  readonly minutes: ReadonlyArray<number>;
  readonly hours: ReadonlyArray<number>;
  readonly daysOfMonth: ReadonlyArray<number>;
  readonly months: ReadonlyArray<number>;
  readonly daysOfWeek: ReadonlyArray<number>;
  readonly dayOfMonthRestricted: boolean;
  readonly dayOfWeekRestricted: boolean;
}

const MONTH_NAMES: Readonly<Record<string, number>> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const WEEKDAY_NAMES: Readonly<Record<string, number>> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

// Max possible days in each calendar month (Feb allows 29 for leap years).
const MAX_DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

interface FieldSpec {
  readonly min: number;
  readonly max: number;
  readonly names?: Readonly<Record<string, number>>;
  readonly mapSevenToZero?: boolean;
}

const MINUTE_SPEC: FieldSpec = { min: 0, max: 59 };
const HOUR_SPEC: FieldSpec = { min: 0, max: 23 };
const DOM_SPEC: FieldSpec = { min: 1, max: 31 };
const MONTH_SPEC: FieldSpec = { min: 1, max: 12, names: MONTH_NAMES };
const DOW_SPEC: FieldSpec = { min: 0, max: 7, names: WEEKDAY_NAMES, mapSevenToZero: true };

function parseAtomValue(raw: string, spec: FieldSpec): number | null {
  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    if (!Number.isInteger(num) || num < spec.min || num > spec.max) return null;
    return num;
  }
  if (spec.names) {
    const mapped = spec.names[raw.toUpperCase()];
    if (mapped !== undefined) return mapped;
  }
  return null;
}

function parseField(field: string, spec: FieldSpec): ReadonlyArray<number> | null {
  if (!field) return null;
  const values = new Set<number>();
  const parts = field.split(",");
  for (const part of parts) {
    if (!part) return null;
    const slashParts = part.split("/");
    if (slashParts.length > 2) return null;
    const rangeExpr = slashParts[0]!;
    let step = 1;
    if (slashParts.length === 2) {
      const stepRaw = slashParts[1]!;
      if (!/^\d+$/.test(stepRaw)) return null;
      step = Number(stepRaw);
      if (!Number.isInteger(step) || step < 1) return null;
    }

    let start: number;
    let end: number;
    if (rangeExpr === "*") {
      start = spec.min;
      end = spec.mapSevenToZero ? 6 : spec.max;
    } else if (rangeExpr.includes("-")) {
      const bounds = rangeExpr.split("-");
      if (bounds.length !== 2) return null;
      const first = parseAtomValue(bounds[0]!, spec);
      const last = parseAtomValue(bounds[1]!, spec);
      if (first === null || last === null || last < first) return null;
      start = first;
      end = last;
    } else {
      const single = parseAtomValue(rangeExpr, spec);
      if (single === null) return null;
      start = single;
      // Standard Vixie cron: `value/step` runs from `value` to field max.
      end = slashParts.length === 2 ? (spec.mapSevenToZero ? 6 : spec.max) : single;
      if (end < start) {
        // e.g. `7/2` on dayOfWeek: treat single 7 as Sunday (0) when stepping.
        if (spec.mapSevenToZero && start === 7) {
          start = 0;
          end = 6;
        } else {
          return null;
        }
      }
    }

    for (let v = start; v <= end; v += step) {
      values.add(spec.mapSevenToZero && v === 7 ? 0 : v);
    }
  }
  return [...values].sort((a, b) => a - b);
}

export function normalizeCronExpression(expression: string): string {
  return expression.trim().replace(/\s+/g, " ");
}

function hasReachableCalendarDate(
  daysOfMonth: ReadonlyArray<number>,
  months: ReadonlyArray<number>,
  dayOfWeekRestricted: boolean,
): boolean {
  // When both DOM and DOW are restricted, Vixie OR semantics still match any weekday in the month.
  if (dayOfWeekRestricted) return true;
  for (const month of months) {
    const maxDay = MAX_DAYS_IN_MONTH[month - 1] ?? 0;
    if (daysOfMonth.some((day) => day <= maxDay)) return true;
  }
  return false;
}

export function parseCronExpression(expression: string): ParsedCronSchedule | null {
  const normalized = normalizeCronExpression(expression);
  if (!normalized) return null;
  const fields = normalized.split(" ");
  if (fields.length !== 5) return null;

  const minutes = parseField(fields[0]!, MINUTE_SPEC);
  const hours = parseField(fields[1]!, HOUR_SPEC);
  const daysOfMonth = parseField(fields[2]!, DOM_SPEC);
  const months = parseField(fields[3]!, MONTH_SPEC);
  const daysOfWeek = parseField(fields[4]!, DOW_SPEC);
  if (!minutes || !hours || !daysOfMonth || !months || !daysOfWeek) return null;

  const dayOfMonthRestricted = fields[2] !== "*";
  const dayOfWeekRestricted = fields[4] !== "*";
  if (!hasReachableCalendarDate(daysOfMonth, months, dayOfWeekRestricted)) return null;

  return {
    minutes,
    hours,
    daysOfMonth,
    months,
    daysOfWeek,
    dayOfMonthRestricted,
    dayOfWeekRestricted,
  };
}

export function isValidCronExpression(expression: string): boolean {
  return parseCronExpression(expression) !== null;
}

function sameNumberArray(a: ReadonlyArray<number>, b: ReadonlyArray<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function effectiveDayOfMonthRestricted(parsed: ParsedCronSchedule): boolean {
  return parsed.dayOfMonthRestricted && parsed.daysOfMonth.length < 31;
}

function effectiveDayOfWeekRestricted(parsed: ParsedCronSchedule): boolean {
  return parsed.dayOfWeekRestricted && parsed.daysOfWeek.length < 7;
}

export function isSameCronExpression(a: string, b: string): boolean {
  const parsedA = parseCronExpression(a);
  const parsedB = parseCronExpression(b);
  if (!parsedA || !parsedB) {
    return normalizeCronExpression(a) === normalizeCronExpression(b);
  }
  const domRestA = effectiveDayOfMonthRestricted(parsedA);
  const domRestB = effectiveDayOfMonthRestricted(parsedB);
  const dowRestA = effectiveDayOfWeekRestricted(parsedA);
  const dowRestB = effectiveDayOfWeekRestricted(parsedB);
  return (
    sameNumberArray(parsedA.minutes, parsedB.minutes) &&
    sameNumberArray(parsedA.hours, parsedB.hours) &&
    sameNumberArray(parsedA.months, parsedB.months) &&
    domRestA === domRestB &&
    dowRestA === dowRestB &&
    (!domRestA || sameNumberArray(parsedA.daysOfMonth, parsedB.daysOfMonth)) &&
    (!dowRestA || sameNumberArray(parsedA.daysOfWeek, parsedB.daysOfWeek))
  );
}

export const CronExpression = TrimmedNonEmptyString.check(
  Schema.isMaxLength(200),
  Schema.makeFilter(
    (value) => isValidCronExpression(value) || "Expected a valid 5-field cron expression.",
  ),
).annotate({
  description: "5-field cron expression: minute hour day-of-month month day-of-week.",
});
