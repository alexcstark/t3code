import {
  type BotDefinition,
  type BotLink,
  type ScheduledTask,
  type ThreadBotProfile,
} from "@t3tools/contracts";

export function botFileId(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 70)
    .replace(/^-|-$/g, "");
}

export function botForGit(input: {
  id: string;
  name: string;
  profile: ThreadBotProfile;
  selectedMemories: ReadonlySet<string>;
  tasks: ReadonlyArray<ScheduledTask>;
  timezone: string;
}) {
  const { profile } = input;
  const routines: Array<BotDefinition["routines"][number]> = [];
  const linked: Array<BotLink["routines"][number]> = [];
  const ids = new Set(profile.link?.routines.map((r) => r.id));
  for (const task of input.tasks) {
    if (task.schedule.type !== "fixed_time" && task.schedule.type !== "interval") continue;
    const stem = botFileId(task.title) || "routine";
    let id = profile.link?.routines.find((r) => r.taskId === task.id)?.id;
    if (!id && !task.enabled) continue;
    if (!id) {
      id = stem;
      for (let n = 2; ids.has(id); n++) id = stem + "-" + n;
      ids.add(id);
    }
    const schedule =
      task.schedule.type === "fixed_time"
        ? { ...task.schedule, timezone: input.timezone }
        : task.schedule;
    linked.push({ id, taskId: task.id });
    routines.push({ id, name: task.title, prompt: task.prompt, schedule });
  }
  const definition: BotDefinition = {
    id: input.id,
    name: input.name,
    avatar: profile.avatar,
    instructions: profile.instructions,
    memories: profile.memories.filter((memory) => input.selectedMemories.has(memory)),
    routines,
  };
  return { definition, linked };
}

export function importedMemories(profile: ThreadBotProfile | undefined, definition: BotDefinition) {
  const local = (profile?.memories ?? []).filter(
    (value) => !profile?.link?.sharedMemories.includes(value),
  );
  return Array.from(new Set([...local, ...definition.memories]));
}
