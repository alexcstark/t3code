import { BotDefinition, BotDefinitionId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { parseDocument, stringify } from "yaml";

const Base = {
  id: BotDefinitionId,
  name: Schema.String,
  prompt: Schema.String,
};
const Header = Schema.Struct({
  version: Schema.Literal(1),
  id: BotDefinitionId,
  name: Schema.String,
  avatar: Schema.optional(BotDefinition.fields.avatar),
  memories: Schema.optional(BotDefinition.fields.memories),
  routines: Schema.optional(
    Schema.Array(
      Schema.Union([
        Schema.Struct({ ...Base, cron: Schema.String, timezone: Schema.String }),
        Schema.Struct({ ...Base, everyMinutes: Schema.Number }),
      ]),
    ),
  ),
});
const strict = { onExcessProperty: "error" } as const;
const decodeHeader = Schema.decodeUnknownSync(Header, strict);
const decodeDefinition = Schema.decodeUnknownSync(BotDefinition, strict);

function fixedSchedule(cron: string, timezone: string) {
  const match = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-6](?:-[0-6])?(?:,[0-6](?:-[0-6])?)*)$/.exec(
    cron,
  );
  if (!match) throw new Error("Expected one fixed time and optional weekdays.");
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

export function parseBotMarkdown(markdown: string, filename: string) {
  const source = markdown.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
  const header = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(source);
  if (!header) throw new Error("Expected a YAML header.");
  const doc = parseDocument(header[1]!, { schema: "core", prettyErrors: false });
  if (doc.errors.length || doc.warnings.length) throw new Error("Invalid YAML.");
  const data = decodeHeader(doc.toJS({ maxAliasCount: 0 }));
  if (filename !== data.id + ".md") throw new Error("File name and id must match.");
  return decodeDefinition({
    id: data.id,
    name: data.name,
    avatar: data.avatar ?? 1,
    instructions: source.slice(header[0].length).trim(),
    memories: data.memories ?? [],
    routines: (data.routines ?? []).map((routine) => ({
      id: routine.id,
      name: routine.name,
      prompt: routine.prompt,
      schedule:
        "cron" in routine
          ? fixedSchedule(routine.cron, routine.timezone)
          : { type: "interval", everyMs: routine.everyMinutes * 60000 },
    })),
  });
}

export function renderBotMarkdown(definition: BotDefinition) {
  const routines = definition.routines.map(({ id, name, prompt, schedule }) => {
    if (schedule.type === "interval")
      return { id, name, everyMinutes: schedule.everyMs / 60000, prompt };
    const [hour, minute] = schedule.timeOfDay.split(":").map(Number);
    const days = schedule.weekdays?.join(",") || "*";
    return {
      id,
      name,
      cron: [minute, hour, "*", "*", days === "1,2,3,4,5" ? "1-5" : days].join(" "),
      timezone: schedule.timezone,
      prompt,
    };
  });
  const yaml = stringify(
    {
      version: 1,
      id: definition.id,
      name: definition.name,
      avatar: definition.avatar,
      ...(definition.memories.length ? { memories: definition.memories } : {}),
      ...(routines.length ? { routines } : {}),
    },
    { lineWidth: 0 },
  );
  return "---\n" + yaml + "---\n\n" + definition.instructions.trim() + "\n";
}
