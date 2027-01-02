import {
  BotDefinition,
  BotDefinitionId,
  normalizeCronExpression,
  parseCronExpression,
  ProviderOptionSelectionValue,
  TrimmedNonEmptyString,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { parseDocument, stringify } from "yaml";

const compareCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const Base = {
  id: BotDefinitionId,
  name: Schema.String,
  prompt: Schema.String,
  session: Schema.optional(Schema.Literal("fresh")),
};
const StrictProviderId = Schema.String.check(Schema.isPattern(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/));
const StrictOptionKey = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(64),
  Schema.isPattern(/^\S(?:.*\S)?$/),
);
const HeaderModel = Schema.Struct({
  provider: StrictProviderId,
  model: TrimmedNonEmptyString,
  options: Schema.optional(Schema.Record(StrictOptionKey, ProviderOptionSelectionValue)),
});
const Header = Schema.Struct({
  version: Schema.Literal(1),
  id: BotDefinitionId,
  parent: Schema.optional(BotDefinitionId),
  name: Schema.String,
  avatar: Schema.optional(BotDefinition.fields.avatar),
  model: Schema.optional(HeaderModel),
  instructionsFromGit: BotDefinition.fields.instructionsFromGit,
  memories: Schema.optional(BotDefinition.fields.memories),
  routines: Schema.optional(
    Schema.Array(
      Schema.Union([
        Schema.Struct({ ...Base, cron: Schema.String, timezone: Schema.String }),
        Schema.Struct({ ...Base, everyMinutes: Schema.Number }),
        // BotDefinition checks the webhook settings.
        Schema.Struct({ ...Base, webhook: Schema.Record(Schema.String, Schema.Unknown) }),
      ]),
    ),
  ),
});
const strict = { onExcessProperty: "error" } as const;
const decodeHeader = Schema.decodeUnknownSync(Header, strict);
const decodeDefinition = Schema.decodeUnknownSync(BotDefinition, strict);

type ParsedModel = NonNullable<typeof Header.Type.model>;
type ParsedRoutine = NonNullable<typeof Header.Type.routines>[number];

function parseModel(model: ParsedModel) {
  const options = Object.entries(model.options ?? {})
    .toSorted(([a], [b]) => compareCodePoint(a, b))
    .map(([id, value]) => ({ id, value }));
  return {
    instanceId: model.provider,
    model: model.model,
    ...(options.length ? { options } : {}),
  };
}

function renderModel(model: NonNullable<BotDefinition["model"]>) {
  const options = (model.options ?? [])
    .toSorted((a, b) => compareCodePoint(a.id, b.id))
    .map((option) => [option.id, option.value] as const);
  return {
    provider: model.instanceId,
    model: model.model,
    ...(options.length ? { options: Object.fromEntries(options) } : {}),
  };
}

function parseSchedule(routine: ParsedRoutine) {
  if ("webhook" in routine) return { type: "webhook", signature: null, ...routine.webhook };
  if ("cron" in routine) return cronOrFixedSchedule(routine.cron, routine.timezone);
  return { type: "interval", everyMs: routine.everyMinutes * 60000 };
}

function cronOrFixedSchedule(cron: string, timezone: string) {
  const normalized = normalizeCronExpression(cron);
  // Keep simple single-time crons as `fixed_time` for backward compatibility with existing UIs/tasks.
  const match = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-6](?:-[0-6])?(?:,[0-6](?:-[0-6])?)*)$/.exec(
    normalized,
  );
  if (match) {
    const minute = Number(match[1]);
    const hour = Number(match[2]);
    if (minute >= 0 && minute <= 59 && hour >= 0 && hour <= 23) {
      const days = match[3]!;
      const weekdays =
        days === "*"
          ? []
          : days.split(",").flatMap((part) => {
              const [first, last] = part.split("-").map(Number);
              if (first === undefined || (last !== undefined && last < first))
                throw new Error("Invalid weekday range.");
              return Array.from({ length: (last ?? first) - first + 1 }, (_, i) => first + i);
            });
      return {
        type: "fixed_time",
        timeOfDay: match[2]!.padStart(2, "0") + ":" + match[1]!.padStart(2, "0"),
        ...(weekdays.length ? { weekdays } : {}),
        timezone,
      };
    }
  }
  if (!parseCronExpression(normalized)) {
    throw new Error("Expected a valid 5-field cron expression.");
  }
  return {
    type: "cron",
    expression: normalized,
    timezone,
  };
}

export function parseBotMarkdown(markdown: string, filename: string) {
  const source = markdown.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
  const header = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(source);
  if (!header) throw new Error("Expected a YAML header.");
  const doc = parseDocument(header[1]!, { schema: "core", prettyErrors: false });
  if (doc.errors.length || doc.warnings.length) throw new Error("Invalid YAML.");
  const data = decodeHeader(doc.toJS({ maxAliasCount: 0 }));
  if (filename !== data.id + ".md") throw new Error("File name and id must match.");
  if (data.parent === data.id) throw new Error("A bot cannot be its own parent.");
  return decodeDefinition({
    id: data.id,
    ...(data.parent ? { parent: data.parent } : {}),
    name: data.name,
    avatar: data.avatar ?? 1,
    ...(data.model ? { model: parseModel(data.model) } : {}),
    instructions: source.slice(header[0].length).trim(),
    instructionsFromGit: data.instructionsFromGit,
    memories: data.memories ?? [],
    routines: (data.routines ?? []).map((routine) => ({
      id: routine.id,
      name: routine.name,
      prompt: routine.prompt,
      ...(routine.session ? { session: routine.session } : {}),
      schedule: parseSchedule(routine),
    })),
  });
}

export function renderBotMarkdown(definition: BotDefinition) {
  if (definition.parent === definition.id) throw new Error("A bot cannot be its own parent.");
  const routines = definition.routines.map(({ id, name, prompt, schedule, session }) => {
    const rest = { ...(session ? { session } : {}), prompt };
    if (schedule.type === "webhook") {
      const { type: _, signature, ...settings } = schedule;
      return { id, name, webhook: { ...(signature ? { signature } : {}), ...settings }, ...rest };
    }
    if (schedule.type === "interval")
      return { id, name, everyMinutes: schedule.everyMs / 60000, ...rest };
    if (schedule.type === "cron")
      return { id, name, cron: schedule.expression, timezone: schedule.timezone, ...rest };
    const [hour, minute] = schedule.timeOfDay.split(":").map(Number);
    const days = schedule.weekdays?.join(",") || "*";
    return {
      id,
      name,
      cron: [minute, hour, "*", "*", days === "1,2,3,4,5" ? "1-5" : days].join(" "),
      timezone: schedule.timezone,
      ...rest,
    };
  });
  const yaml = stringify(
    {
      version: 1,
      id: definition.id,
      ...(definition.parent ? { parent: definition.parent } : {}),
      name: definition.name,
      avatar: definition.avatar,
      ...(definition.model ? { model: renderModel(definition.model) } : {}),
      ...(definition.instructionsFromGit && {
        instructionsFromGit: definition.instructionsFromGit,
      }),
      ...(definition.memories.length ? { memories: definition.memories } : {}),
      ...(routines.length ? { routines } : {}),
    },
    { lineWidth: 0 },
  );
  return "---\n" + yaml + "---\n\n" + definition.instructions.trim() + "\n";
}
