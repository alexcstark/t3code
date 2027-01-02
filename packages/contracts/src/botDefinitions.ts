import * as Schema from "effect/Schema";
import {
  NonNegativeInt,
  ProjectId,
  ScheduledTaskId,
  TrimmedNonEmptyString,
} from "./baseSchemas.ts";
import { CronExpression } from "./cron.ts";
import { ProviderInstanceId } from "./providerInstance.ts";
import { ScheduledTaskWebhookSchedule } from "./scheduledTaskWebhook.ts";

export const BOT_MEMORY_LIMIT = 32;
export const BOT_MEMORY_MAX_LENGTH = 500;
export const BotMemories = Schema.Array(
  TrimmedNonEmptyString.check(Schema.isMaxLength(BOT_MEMORY_MAX_LENGTH)),
).check(Schema.isMaxLength(BOT_MEMORY_LIMIT), Schema.isUnique());

export const BotDefinitionId = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9_-]{0,79}$/));
const Branch = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/));
const GitObjectId = Schema.String.check(Schema.isPattern(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/));

// Presence opts the imported bot into following its branch. An empty list follows the bot alone.
const InstructionsFromGit = Schema.optional(
  Schema.Array(
    Schema.String.check(
      Schema.isMaxLength(240),
      Schema.isPattern(/^(?:[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.md$/),
    ),
  ).check(Schema.isMaxLength(8), Schema.isUnique()),
);

export const BotSource = Schema.Struct({
  projectId: ProjectId,
  branch: Branch,
  id: BotDefinitionId,
  parent: Schema.optional(BotDefinitionId),
});
export const BotLink = Schema.Struct({
  ...BotSource.fields,
  origin: TrimmedNonEmptyString,
  blob: GitObjectId,
  sharedMemories: BotMemories,
  instructionsFromGit: InstructionsFromGit,
  routines: Schema.Array(Schema.Struct({ id: BotDefinitionId, taskId: ScheduledTaskId })),
});
export type BotLink = typeof BotLink.Type;

export const BOT_INSTRUCTIONS_MAX_LENGTH = 4000;
// Unbounded non-negative int so adding avatars never breaks older clients' shell sync; UI falls back for unknown indices.
export const BotAvatarIndex = NonNegativeInt;
const Name = TrimmedNonEmptyString.check(Schema.isMaxLength(160));
const Routine = Schema.Struct({
  id: BotDefinitionId,
  name: Name,
  prompt: TrimmedNonEmptyString.check(Schema.isMaxLength(8000)),
  /** Each run starts a fresh provider session. Omitted: continue the conversation. */
  session: Schema.optional(Schema.Literal("fresh")),
  schedule: Schema.Union([
    Schema.Struct({
      type: Schema.Literal("fixed_time"),
      timeOfDay: Schema.String.check(Schema.isPattern(/^([01]?\d|2[0-3]):[0-5]\d$/)),
      weekdays: Schema.optional(
        Schema.Array(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 }))).check(
          Schema.isUnique(),
        ),
      ),
      timezone: TrimmedNonEmptyString,
    }),
    Schema.Struct({
      type: Schema.Literal("cron"),
      expression: CronExpression,
      timezone: TrimmedNonEmptyString,
    }),
    Schema.Struct({
      type: Schema.Literal("interval"),
      everyMs: Schema.Int.check(Schema.isBetween({ minimum: 60000, maximum: 31536000000 })),
    }),
    // Carries no URL token or signing secret; both stay on the server that runs the bot.
    ScheduledTaskWebhookSchedule,
  ]),
});
const BOT_MODEL_MAX_LENGTH = 200;
const BOT_MODEL_OPTIONS_LIMIT = 32;
const BotModelOptionId = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(64),
  Schema.isPattern(/^\S(?:.*\S)?$/),
);
const BotModelOptionValue = Schema.Union([
  TrimmedNonEmptyString.check(Schema.isMaxLength(BOT_MODEL_MAX_LENGTH)),
  Schema.Boolean,
]);
const BotModelOption = Schema.Struct({
  id: BotModelOptionId,
  value: BotModelOptionValue,
});
export const BotModelSelection = Schema.Struct({
  instanceId: ProviderInstanceId,
  model: TrimmedNonEmptyString.check(Schema.isMaxLength(BOT_MODEL_MAX_LENGTH)),
  options: Schema.optionalKey(
    Schema.Array(BotModelOption).check(
      Schema.isMaxLength(BOT_MODEL_OPTIONS_LIMIT),
      Schema.makeFilter((items) => new Set(items.map((item) => item.id)).size === items.length),
    ),
  ),
});

export const BotDefinition = Schema.Struct({
  id: BotDefinitionId,
  parent: Schema.optional(BotDefinitionId),
  name: Name,
  avatar: BotAvatarIndex,
  model: Schema.optional(BotModelSelection),
  instructionsFromGit: InstructionsFromGit,
  instructions: Schema.String.check(Schema.isMaxLength(BOT_INSTRUCTIONS_MAX_LENGTH)),
  memories: BotMemories,
  routines: Schema.Array(Routine).check(
    Schema.isMaxLength(32),
    Schema.makeFilter((items) => new Set(items.map((item) => item.id)).size === items.length),
  ),
});
export type BotDefinition = typeof BotDefinition.Type;

export const BotRepository = Schema.Struct({ cwd: TrimmedNonEmptyString, branch: Branch });
export type BotRepository = typeof BotRepository.Type;
export const BotCatalog = Schema.Struct({
  origin: TrimmedNonEmptyString,
  base: GitObjectId,
  branchExists: Schema.Boolean,
  defaultBranch: TrimmedNonEmptyString,
  entries: Schema.Array(Schema.Struct({ blob: GitObjectId, definition: BotDefinition })),
});
export type BotCatalog = typeof BotCatalog.Type;
export const PublishBotInput = Schema.Struct({
  ...BotRepository.fields,
  origin: TrimmedNonEmptyString,
  base: GitObjectId,
  blob: Schema.NullOr(GitObjectId),
  definition: BotDefinition,
});
export type PublishBotInput = typeof PublishBotInput.Type;
export const PublishedBot = Schema.Struct({ commit: GitObjectId, blob: GitObjectId });
export type PublishedBot = typeof PublishedBot.Type;
