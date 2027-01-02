import {
  type BotDefinition,
  type BotLink,
  type ModelSelection,
  type ScheduledTask,
  type ScheduledTaskUpsertSchedule,
  type ThreadBotProfile,
} from "@t3tools/contracts";

export function botFileId(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 70)
    .replace(/^-|-$/g, "");
}

type Routine = BotDefinition["routines"][number];

function scheduleForGit(
  schedule: Exclude<ScheduledTask["schedule"], { type: "once" }>,
  timezone: string,
): Routine["schedule"] {
  if (schedule.type === "fixed_time" || schedule.type === "cron")
    return { ...schedule, timezone: schedule.timezone ?? timezone };
  if (schedule.type === "interval") return schedule;
  const { signature, maxDeliveryAgeMinutes, dedupe, filters } = schedule;
  return {
    type: "webhook",
    signature,
    ...(maxDeliveryAgeMinutes ? { maxDeliveryAgeMinutes } : {}),
    ...(dedupe && Object.keys(dedupe).length ? { dedupe } : {}),
    ...(filters?.length ? { filters } : {}),
  };
}

function sameRoutineScheduleFamily(
  a: ScheduledTask["schedule"]["type"],
  b: Routine["schedule"]["type"],
): boolean {
  if (a === b) return true;
  return (a === "fixed_time" || a === "cron") && (b === "fixed_time" || b === "cron");
}

/** Pairs each routine with the live task it updates: its linked task, else an unlinked one with its name and trigger. */
export function tasksForRoutines(
  routines: ReadonlyArray<Routine>,
  link: BotLink | undefined,
  tasks: ReadonlyArray<ScheduledTask>,
) {
  const claimed = new Set<string>(link?.routines.map((r) => r.taskId));
  const matches = new Map<string, ScheduledTask>();
  for (const routine of routines) {
    const mapped = link?.routines.find((r) => r.id === routine.id)?.taskId;
    const task =
      tasks.find((t) => t.id === mapped) ??
      tasks.find(
        (t) =>
          !claimed.has(t.id) &&
          t.title === routine.name &&
          sameRoutineScheduleFamily(t.schedule.type, routine.schedule.type),
      );
    if (!task) continue;
    claimed.add(task.id);
    matches.set(routine.id, task);
  }
  return matches;
}

export function needsSecret(routine: Routine, task: ScheduledTask | undefined) {
  return (
    routine.schedule.type === "webhook" &&
    routine.schedule.signature !== null &&
    !task?.webhook?.hasSecret
  );
}

/** Omitted dedupe and filters keep the stored ones on save, so send empty values to clear them. */
export function scheduleForTask(
  schedule: Routine["schedule"],
  secret: string | undefined,
): ScheduledTaskUpsertSchedule {
  if (schedule.type !== "webhook") return schedule;
  return {
    ...schedule,
    signature: schedule.signature && { ...schedule.signature, ...(secret ? { secret } : {}) },
    dedupe: schedule.dedupe ?? {},
    filters: schedule.filters ?? [],
  };
}

const compareCodePoint = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function canonicalBotModel(model: ModelSelection): ModelSelection {
  const options = (model.options ?? [])
    .toSorted((a, b) => compareCodePoint(a.id, b.id))
    .map((option) => ({ id: option.id, value: option.value }));
  return {
    instanceId: model.instanceId,
    model: model.model,
    ...(options.length ? { options } : {}),
  };
}

export function formatBotModel(model: ModelSelection): string {
  const normalized = canonicalBotModel(model);
  const options = (normalized.options ?? []).map((option) => `${option.id}: ${option.value}`);
  return [
    normalized.instanceId,
    normalized.model,
    ...(options.length ? [options.join(", ")] : []),
  ].join(" · ");
}

export function resolveImportedBotModel(input: {
  definitionModel: ModelSelection | undefined;
  currentModel: ModelSelection | undefined;
  fallbackModel: ModelSelection | null;
  availableInstanceIds: ReadonlySet<string>;
}): { selection: ModelSelection | null; missingProvider: string | null } {
  const { definitionModel, currentModel, fallbackModel, availableInstanceIds } = input;
  if (!definitionModel) return { selection: currentModel ?? fallbackModel, missingProvider: null };
  if (availableInstanceIds.has(definitionModel.instanceId)) {
    return { selection: definitionModel, missingProvider: null };
  }
  return {
    selection: currentModel ?? fallbackModel,
    missingProvider: definitionModel.instanceId,
  };
}

export function botForGit(input: {
  id: string;
  parent?: string | undefined;
  name: string;
  profile: ThreadBotProfile;
  modelSelection?: ModelSelection;
  selectedMemories: ReadonlySet<string>;
  tasks: ReadonlyArray<ScheduledTask>;
  timezone: string;
}) {
  const { profile } = input;
  const routines: Array<Routine> = [];
  const linked: Array<BotLink["routines"][number]> = [];
  const ids = new Set(profile.link?.routines.map((r) => r.id));
  for (const task of input.tasks) {
    if (task.schedule.type === "once") continue;
    const stem = botFileId(task.title) || "routine";
    let id = profile.link?.routines.find((r) => r.taskId === task.id)?.id;
    if (!id && !task.enabled) continue;
    if (!id) {
      id = stem;
      for (let n = 2; ids.has(id); n++) id = stem + "-" + n;
      ids.add(id);
    }
    linked.push({ id, taskId: task.id });
    routines.push({
      id,
      name: task.title,
      prompt: task.prompt,
      ...(task.threadMode === "fresh_session" ? { session: "fresh" as const } : {}),
      schedule: scheduleForGit(task.schedule, input.timezone),
    });
  }
  const parent = input.parent && input.parent !== input.id ? input.parent : undefined;
  const definition: BotDefinition = {
    id: input.id,
    ...(parent ? { parent } : {}),
    name: input.name,
    avatar: profile.avatar,
    ...(input.modelSelection ? { model: canonicalBotModel(input.modelSelection) } : {}),
    instructions: profile.instructions,
    instructionsFromGit: profile.link?.instructionsFromGit,
    memories: profile.memories.filter((memory) => input.selectedMemories.has(memory)),
    routines,
  };
  return { definition, linked };
}
