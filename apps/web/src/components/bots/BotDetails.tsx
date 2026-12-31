import { useProjects, useQuietThreadShells } from "~/state/entities";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { useComposerDraftStore } from "~/composerDraftStore";
import { getCustomModelOptionsByInstance } from "~/modelSelection";
import { providerInstanceEntriesFor } from "~/providerInstances";
import { useBotResult } from "./useBotResult";
import { useAtomValue } from "@effect/atom-react";
import { Link } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentThreadShell,
  ThreadStructure,
  ThreadStructureThread,
} from "@t3tools/client-runtime/state/models";
import {
  AuthOrchestrationOperateScope,
  AuthSourceControlWriteScope,
  BOT_MEMORY_LIMIT,
  BOT_MEMORY_MAX_LENGTH,
  type EnvironmentId,
  type ModelSelection,
  type ProviderInstanceId,
  type ProviderOptionSelections,
  type ScheduledTask,
  type ThreadBotProfile,
  type ThreadId,
} from "@t3tools/contracts";
import {
  createModelSelection,
  modelSelectionsEqual,
  pickModelSelection,
} from "@t3tools/shared/model";
import { useGT, useMessages, useLocale } from "gt-react";
import {
  Maximize2,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  CircleAlert,
  Clock3,
  Cpu,
  GitFork,
  GitBranch,
  Network,
  Pause,
  Pencil,
  Play,
  Plus,
  ScrollText,
} from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useThreadAutomations } from "../chat/ThreadAutomationsPanel";
import { ProviderModelPicker } from "../chat/ProviderModelPicker";
import { TraitsPicker } from "../chat/TraitsPicker";
import { useEnvironment } from "~/state/environments";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "~/state/server";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { buildThreadRouteParams } from "~/threadRoutes";
import { runtimeModeConfig } from "../chat/runtimeModeConfig";
import { scheduleLabel } from "../settings/scheduledTasksSettings.logic";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogPopup,
  DialogHeader,
  DialogTitle,
  DialogPanel,
  DialogFooter,
  DialogDescription,
} from "../ui/dialog";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { BotAvatar, BotFields } from "./BotAvatar";
import { BotStatus } from "./BotList";
import {
  botTreeKey,
  buildBotTree,
  descendantBotIds,
  findBotTreeNode,
  resolveParentBot,
} from "./botTree";

const NONE_PARENT_BOT = "__none__";
const BotGitDialog = lazy(() => import("./BotGitDialog"));
const RoutineEditor = lazy(() => import("./RoutineEditor"));
type Bot = NonNullable<ThreadStructureThread["bot"]>;
type Edit = { bot: Bot; title: string; field: "profile" | number };
type BotProps = {
  environmentId: EnvironmentId;
  thread: ThreadStructureThread;
  bot: Bot;
  subagents: ThreadStructure["subagents"];
};

function BotEditor({
  edit,
  parentCandidates,
  initialParentId,
  save,
  close,
  busy,
}: {
  edit: Edit;
  parentCandidates: readonly EnvironmentThreadShell[];
  initialParentId: ThreadId | null;
  save: (
    profile: ThreadBotProfile | null,
    title?: string,
    options?: { readonly parentChanged?: boolean },
  ) => void;
  close: () => void;
  busy: boolean;
}) {
  const gt = useGT();
  const { field, bot } = edit;
  const [name, setName] = useState(edit.title);
  const [avatar, setAvatar] = useState(bot.avatar);
  const [instructions, setInstructions] = useState(bot.instructions);
  const [parentBotThreadId, setParentBotThreadId] = useState<ThreadId | null>(initialParentId);
  const [value, setValue] = useState(typeof field === "number" ? (bot.memories[field] ?? "") : "");
  const [removing, setRemoving] = useState(false);
  const old = typeof field === "number" && field < bot.memories.length;
  const selectedParent =
    parentCandidates.find((candidate) => candidate.id === parentBotThreadId) ?? null;
  const submit = (removeMemory = false) => {
    if (removing) {
      save(null);
      return;
    }
    if (field === "profile") {
      const parentChanged = parentBotThreadId !== initialParentId;
      const nextParentId = parentChanged
        ? (selectedParent?.id ?? undefined)
        : bot.parentBotThreadId;
      save(
        {
          avatar,
          instructions: instructions.trim(),
          memories: bot.memories,
          paused: bot.paused,
          ...(nextParentId ? { parentBotThreadId: nextParentId } : {}),
        },
        name.trim() === edit.title ? undefined : name.trim(),
        { parentChanged },
      );
      return;
    }
    if (typeof field === "number") {
      const memories = [...bot.memories];
      memories.splice(field, 1, ...(removeMemory ? [] : [value.trim()]));
      save({
        avatar: bot.avatar,
        instructions: bot.instructions,
        paused: bot.paused,
        memories,
        ...(bot.parentBotThreadId ? { parentBotThreadId: bot.parentBotThreadId } : {}),
      });
    }
  };
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {removing
              ? gt("Convert to regular thread?")
              : field === "profile"
                ? gt("Edit bot")
                : old
                  ? gt("Edit memory")
                  : gt("Add memory")}
          </DialogTitle>
          <DialogDescription>
            {removing
              ? gt(
                  "The thread keeps its history and scheduled tasks. Bot instructions and memory will be removed. Paused routines may run again.",
                )
              : gt("Changes apply to future messages and routines on this machine.")}
          </DialogDescription>
        </DialogHeader>
        {removing ? null : (
          <DialogPanel>
            <div className="grid gap-4">
              {field === "profile" ? (
                <>
                  <BotFields
                    {...{ name, avatar, instructions }}
                    onName={setName}
                    onAvatar={setAvatar}
                    onInstructions={setInstructions}
                  />
                  {parentCandidates.length > 0 || initialParentId !== null ? (
                    <div className="grid gap-1.5 text-sm">
                      {gt("Parent bot")}
                      <Select
                        value={selectedParent ? selectedParent.id : NONE_PARENT_BOT}
                        disabled={busy}
                        onValueChange={(nextValue) =>
                          setParentBotThreadId(
                            !nextValue || nextValue === NONE_PARENT_BOT
                              ? null
                              : (nextValue as ThreadId),
                          )
                        }
                      >
                        <SelectTrigger aria-label={gt("Parent bot")}>
                          <SelectValue>
                            {selectedParent ? selectedParent.title : gt("None (top-level)")}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectPopup>
                          <SelectItem value={NONE_PARENT_BOT} label={gt("None (top-level)")}>
                            {gt("None (top-level)")}
                          </SelectItem>
                          {parentCandidates.map((candidate) => (
                            <SelectItem
                              key={candidate.id}
                              value={candidate.id}
                              label={candidate.title}
                            >
                              {candidate.title}
                            </SelectItem>
                          ))}
                        </SelectPopup>
                      </Select>
                    </div>
                  ) : null}
                  <div>
                    <Button
                      variant="ghost-destructive"
                      size="sm"
                      disabled={busy}
                      onClick={() => setRemoving(true)}
                    >
                      {gt("Convert to regular thread")}
                    </Button>
                  </div>
                </>
              ) : (
                <Textarea
                  aria-label={gt("Memory")}
                  value={value}
                  placeholder={gt("What should this bot remember?")}
                  maxLength={BOT_MEMORY_MAX_LENGTH}
                  rows={5}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}
            </div>
          </DialogPanel>
        )}
        <DialogFooter>
          {old ? (
            <Button disabled={busy} variant="ghost-destructive" onClick={() => submit(true)}>
              {gt("Delete memory")}
            </Button>
          ) : null}
          <Button disabled={busy} variant="ghost" onClick={close}>
            {gt("Cancel")}
          </Button>
          <Button
            disabled={
              busy ||
              (!removing &&
                (field === "profile"
                  ? !name.trim()
                  : !value.trim() ||
                    bot.memories.some((entry, i) => i !== field && entry === value.trim())))
            }
            variant={removing ? "destructive" : "default"}
            onClick={() => submit()}
          >
            {removing ? gt("Convert to regular thread") : gt("Save")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function Routines({
  environmentId,
  thread,
  bot,
}: Pick<BotProps, "environmentId" | "thread" | "bot">) {
  const gt = useGT(),
    messages = useMessages(),
    locale = useLocale();
  const {
    timestampFormat,
    tasksQuery: query,
    boundTasks: tasks,
    busyTaskId,
    canOperate,
    runNow,
    toggleEnabled,
  } = useThreadAutomations({ environmentId, threadId: thread.id });
  const [editor, setEditor] = useState<ScheduledTask | null | undefined>(undefined);
  const canEdit = useAtomValue(serverEnvironment.upsertScheduledTask.permissionAtom(environmentId));
  const canToggle = useAtomValue(
    serverEnvironment.setScheduledTaskEnabled.permissionAtom(environmentId),
  );
  return (
    <section className="space-y-3 px-4 py-3.5">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Clock3 size={15} className="text-muted-foreground" />
        {gt("Routines")}
        <span className="flex-1 text-xs text-muted-foreground">{tasks.length}</span>
        {canEdit ? (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={gt("Add routine")}
            onClick={() => setEditor(null)}
          >
            <Plus />
          </Button>
        ) : null}
      </div>
      {query.error ? <p className="text-xs text-destructive">{query.error}</p> : null}
      {query.data && tasks.length === 0 ? (
        <p className="text-xs text-muted-foreground">{gt("No routines yet.")}</p>
      ) : null}
      {tasks.map((task) => (
        <div className="flex items-center gap-2" key={task.id}>
          <button
            type="button"
            className="min-w-0 flex-1 text-left hover:text-primary"
            onClick={() => setEditor(task)}
            disabled={!canEdit}
          >
            <span className="block truncate text-sm">{task.title}</span>
            <span className="block text-xs leading-relaxed text-muted-foreground">
              {scheduleLabel(
                task.schedule,
                timestampFormat,
                query.data?.timeZone,
                task.nextRunAt,
                messages,
                locale,
              )}
            </span>
            {task.blockedByPolicy ? (
              <span className="text-xs text-destructive">{task.blockedByPolicy}</span>
            ) : task.lastRunStatus === "failed" ? (
              <span className="text-xs text-destructive">{task.lastRunError || gt("Failed")}</span>
            ) : null}
          </button>
          {task.schedule.type !== "webhook" && canOperate ? (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt("Run {title} now", { title: task.title })}
              onClick={() => void runNow(task)}
              disabled={
                busyTaskId !== null ||
                bot.paused ||
                task.blockedByPolicy !== undefined ||
                task.lastRunStatus === "running"
              }
            >
              <Play />
            </Button>
          ) : null}
          <Switch
            size="sm"
            aria-label={task.title}
            checked={task.enabled && !bot.paused}
            disabled={
              busyTaskId !== null ||
              !canToggle ||
              bot.paused ||
              (!task.enabled && task.blockedByPolicy !== undefined)
            }
            onCheckedChange={(enabled) => void toggleEnabled(task, enabled)}
          />
        </div>
      ))}
      {editor !== undefined ? (
        <Suspense fallback={<p className="text-xs">{gt("Loading…")}</p>}>
          <RoutineEditor
            environmentId={environmentId}
            thread={thread}
            task={editor}
            onClose={() => setEditor(undefined)}
          />
        </Suspense>
      ) : null}
    </section>
  );
}

export function BotDetails({ thread, environmentId, bot, subagents }: BotProps) {
  const gt = useGT();
  const messages = useMessages();
  const environment = useEnvironment(environmentId);
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const succeeded = useBotResult();
  const update = useOrchestrationCommand(threadEnvironment.updateMetadata);
  const setModelSelection = useOrchestrationCommand(threadEnvironment.setModelSelection);
  const settings = useEnvironmentSettings(environmentId);
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS;
  const instanceEntries = providerInstanceEntriesFor(
    providers,
    settings,
    thread.projectId,
    thread.modelSelection.instanceId,
  );
  const modelOptionsByInstance = getCustomModelOptionsByInstance(
    settings,
    providers,
    thread.modelSelection.instanceId,
    thread.modelSelection.model,
  );
  const activeProvider = providers.find(
    (provider) => provider.instanceId === thread.modelSelection.instanceId,
  );
  const activeEntry = instanceEntries.find(
    (entry) => entry.instanceId === thread.modelSelection.instanceId,
  );
  const activeProviderReady = Boolean(
    activeProvider && activeEntry?.enabled && activeEntry?.isAvailable,
  );
  const [editor, setEditor] = useState<Edit | null>(null);
  const [busy, setBusy] = useState(false);
  const [gitOpen, setGitOpen] = useState(false);
  const canUseGit = useEnvironmentScope(environmentId, AuthSourceControlWriteScope);
  const project = useProjects().find(
    (p) => p.id === thread.projectId && p.environmentId === environmentId,
  );
  const shells = useQuietThreadShells();
  const envBots = shells.filter(
    (shell) =>
      shell.environmentId === environmentId &&
      shell.bot !== undefined &&
      shell.archivedAt === null &&
      shell.deletedAt === null,
  );
  const botTree = buildBotTree(envBots);
  const parentBot = resolveParentBot(envBots, environmentId, thread.id);
  const childBots =
    findBotTreeNode(botTree, botTreeKey({ environmentId, id: thread.id }))?.children.map(
      (child) => child.thread,
    ) ?? [];
  const descendants = descendantBotIds(envBots, environmentId, thread.id);
  const parentCandidates = envBots.filter(
    (candidate) => candidate.id !== thread.id && !descendants.has(candidate.id),
  );
  const initialParentId =
    bot.parentBotThreadId && parentCandidates.some((c) => c.id === bot.parentBotThreadId)
      ? bot.parentBotThreadId
      : (parentBot?.id ?? null);
  const [workspace, setWorkspace] = useState(false);
  const edit = (field: Edit["field"]) => setEditor({ field, bot, title: thread.title });
  const saveModel = async (nextModelSelection: ModelSelection) => {
    if (!canOperate || busy || modelSelectionsEqual(thread.modelSelection, nextModelSelection)) {
      return;
    }
    setBusy(true);
    const result = await setModelSelection({
      environmentId,
      input: { threadId: thread.id, modelSelection: nextModelSelection },
    });
    setBusy(false);
    if (succeeded(result)) {
      useComposerDraftStore
        .getState()
        .setModelSelection(scopeThreadRef(environmentId, thread.id), nextModelSelection, {
          replaceOptions: true,
        });
    }
  };
  const changeModel = (instanceId: ProviderInstanceId, model: string) =>
    void saveModel(pickModelSelection(thread.modelSelection, instanceId, model));
  const changeModelOptions = (nextOptions: ProviderOptionSelections | undefined) =>
    void saveModel(
      createModelSelection(
        thread.modelSelection.instanceId,
        thread.modelSelection.model,
        nextOptions,
      ),
    );
  const save = async (
    profile: ThreadBotProfile | null,
    title?: string,
    options?: { readonly parentChanged?: boolean },
  ) => {
    if (!canOperate || busy) return;
    setBusy(true);
    let nextProfile = profile;
    if (profile && bot.link) {
      const sharedMemories = bot.link.sharedMemories.filter((memory) =>
        profile.memories.includes(memory),
      );
      if (options?.parentChanged) {
        const chosenParent = profile.parentBotThreadId
          ? envBots.find((candidate) => candidate.id === profile.parentBotThreadId)
          : undefined;
        const { parent: _droppedParent, ...restLink } = bot.link;
        nextProfile = {
          ...profile,
          link: {
            ...restLink,
            ...(chosenParent?.bot?.source?.id ? { parent: chosenParent.bot.source.id } : {}),
            sharedMemories,
          },
        };
      } else {
        nextProfile = {
          ...profile,
          link: {
            ...bot.link,
            sharedMemories,
          },
        };
      }
    }
    const result = await update({
      environmentId,
      input: {
        threadId: thread.id,
        ...(title === undefined ? {} : { title }),
        botUpdate: {
          expectedRevision: editor?.bot.revision ?? bot.revision,
          profile: nextProfile,
        },
      },
    });
    setBusy(false);
    if (succeeded(result)) setEditor(null);
  };
  const jobs = subagents.filter((agent) => agent.childThreadId && !agent.remoteChild).toReversed();
  const memories = bot.memories;
  const pause = bot.paused ? gt("Resume routines") : gt("Pause routines");
  const body = (
    <div className="divide-y divide-border text-foreground">
      <section className="space-y-3 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <BotAvatar index={bot.avatar} size={workspace ? 50 : 37} />
          <div className="min-w-0 flex-1">
            {workspace ? (
              <DialogTitle>{thread.title}</DialogTitle>
            ) : (
              <h3 className="truncate text-sm font-semibold">{thread.title}</h3>
            )}
            <div className="flex items-center gap-1.5 text-2xs text-muted-foreground">
              <span
                className={
                  bot.paused
                    ? "size-1.5 shrink-0 rounded-full bg-muted-foreground"
                    : environment?.connection.phase === "connected"
                      ? "size-1.5 shrink-0 rounded-full bg-success"
                      : "size-1.5 shrink-0 rounded-full bg-warning"
                }
              />
              <span className="truncate">{bot.paused ? gt("Paused") : environment?.label}</span> ·{" "}
              {messages(runtimeModeConfig[thread.runtimeMode].label)}
            </div>
            {parentBot ? (
              <Link
                to="/$environmentId/$threadId"
                params={buildThreadRouteParams(scopeThreadRef(environmentId, parentBot.id))}
                className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md bg-muted/70 px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <BotAvatar index={parentBot.bot?.avatar ?? 0} size={13} />
                <span className="truncate">{gt("Under {name}", { name: parentBot.title })}</span>
              </Link>
            ) : null}
          </div>
          {canOperate ? (
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={busy}
              title={pause}
              aria-label={pause}
              onClick={() =>
                void save({
                  avatar: bot.avatar,
                  instructions: bot.instructions,
                  memories,
                  paused: !bot.paused,
                  ...(bot.parentBotThreadId ? { parentBotThreadId: bot.parentBotThreadId } : {}),
                })
              }
            >
              {bot.paused ? <Play /> : <Pause />}
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2 text-sm font-medium">
          <ScrollText size={15} className="text-muted-foreground" />
          <span className="flex-1">{gt("Instructions")}</span>
          {!workspace ? (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt("Expand {name}", { name: thread.title })}
              onClick={() => setWorkspace(true)}
            >
              <Maximize2 />
            </Button>
          ) : null}
          {canOperate ? (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt("Edit bot")}
              onClick={() => edit("profile")}
            >
              <Pencil />
            </Button>
          ) : null}
        </div>
        {bot.link?.instructionsFromGit ? (
          <p className="text-xs wrap-anywhere text-muted-foreground">
            {gt("Runs follow {branch} in Git. The saved copy appears below.", {
              branch: bot.link.branch,
            })}
          </p>
        ) : null}
        <p
          className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere] data-compact:line-clamp-4"
          data-compact={workspace ? undefined : ""}
        >
          {bot.instructions || gt("No instructions yet.")}
        </p>
      </section>
      <section className="space-y-2.5 px-4 py-3.5">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Cpu size={15} className="text-muted-foreground" />
          <span>{gt("Model")}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <ProviderModelPicker
            environmentId={environmentId}
            currentThreadId={thread.id}
            disabled={!canOperate || busy}
            activeInstanceId={thread.modelSelection.instanceId}
            model={thread.modelSelection.model}
            lockedProvider={null}
            instanceEntries={instanceEntries}
            modelOptionsByInstance={modelOptionsByInstance}
            isComposerOwned={false}
            size="sm"
            onInstanceModelChange={changeModel}
          />
          {activeProvider && activeProviderReady ? (
            <TraitsPicker
              provider={activeProvider.driver}
              instanceId={thread.modelSelection.instanceId}
              models={activeProvider.models}
              model={thread.modelSelection.model}
              modelOptions={thread.modelSelection.options}
              allowPromptInjectedEffort={false}
              disabled={!canOperate || busy}
              size="sm"
              onModelOptionsChange={changeModelOptions}
            />
          ) : null}
        </div>
      </section>
      <section className="space-y-2.5 px-4 py-3.5">
        <div className="flex items-center gap-2 text-sm font-medium">
          <BookOpen size={15} className="text-muted-foreground" />
          {gt("Memory")}
          <span className="flex-1 text-xs text-muted-foreground">{memories.length}</span>
          {canOperate ? (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt("Add memory")}
              disabled={memories.length >= BOT_MEMORY_LIMIT}
              onClick={() => edit(memories.length)}
            >
              <Plus />
            </Button>
          ) : null}
        </div>
        {memories.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {gt("Add a note here or start a message with “Remember that…”")}
          </p>
        ) : null}
        {(workspace ? memories : memories.slice(0, 3)).map((memory, i) => (
          <button
            type="button"
            key={memory}
            disabled={!canOperate}
            onClick={() => edit(i)}
            className="flex w-full gap-2 text-left text-sm leading-relaxed text-muted-foreground enabled:hover:text-foreground"
          >
            <span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/65" />
            <span className="whitespace-pre-line [overflow-wrap:anywhere]">{memory}</span>
          </button>
        ))}
        {!workspace && memories.length > 3 ? (
          <Button size="xs" variant="ghost" onClick={() => setWorkspace(true)}>
            {gt("Show all")}
          </Button>
        ) : null}
      </section>
      {canOperate &&
      canUseGit &&
      project &&
      environment?.serverConfig?.environment.capabilities.botDefinitions ? (
        <Button variant="outline" size="sm" disabled={busy} onClick={() => setGitOpen(true)}>
          <GitBranch />
          {gt("Manage in Git")}
        </Button>
      ) : null}
      {gitOpen && project ? (
        <Suspense fallback={null}>
          <BotGitDialog thread={thread} project={project} close={() => setGitOpen(false)} />
        </Suspense>
      ) : null}
      <Routines environmentId={environmentId} thread={thread} bot={bot} />
      {childBots.length > 0 ? (
        <section className="space-y-2.5 px-4 py-3.5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Network size={15} className="text-muted-foreground" />
            {gt("Sub-bots")}
            <span className="flex-1 text-xs text-muted-foreground">{childBots.length}</span>
          </div>
          <ul role="list" className="space-y-1">
            {childBots.map((child) => (
              <li key={child.id}>
                <Link
                  className="flex items-center gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-accent hover:text-foreground"
                  to="/$environmentId/$threadId"
                  params={buildThreadRouteParams(scopeThreadRef(environmentId, child.id))}
                >
                  <BotAvatar index={child.bot?.avatar ?? 0} size={18} />
                  <span className="min-w-0 flex-1 truncate">{child.title}</span>
                  <span className="flex shrink-0 items-center text-2xs text-muted-foreground">
                    <BotStatus thread={child} />
                  </span>
                  <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {jobs.length > 0 ? (
        <section className="space-y-3 px-4 py-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <GitFork size={15} className="text-muted-foreground" />
            {gt("Work threads")}
            <span className="text-xs text-muted-foreground">{jobs.length}</span>
          </div>
          {(workspace ? jobs : jobs.slice(0, 4)).map((job) =>
            job.childThreadId ? (
              <Link
                key={job.id}
                className="flex items-center gap-2 text-sm hover:text-primary"
                to="/$environmentId/$threadId"
                params={buildThreadRouteParams(scopeThreadRef(environmentId, job.childThreadId))}
              >
                {job.status === "completed" ? (
                  <CheckCircle2 className="shrink-0 text-success" size={15} />
                ) : job.status === "failed" ? (
                  <CircleAlert className="shrink-0 text-destructive" size={15} />
                ) : (
                  <CircleDashed className="shrink-0" size={15} />
                )}
                <span className="flex-1 truncate">{job.title || job.prompt}</span>
                <ChevronRight size={14} />
              </Link>
            ) : null,
          )}
          {!workspace && jobs.length > 4 ? (
            <Button size="xs" variant="ghost" onClick={() => setWorkspace(true)}>
              <ChevronDown />
              {gt("Show all")}
            </Button>
          ) : null}
        </section>
      ) : null}
      {editor ? (
        <BotEditor
          edit={editor}
          parentCandidates={parentCandidates}
          initialParentId={initialParentId}
          save={save}
          close={() => setEditor(null)}
          busy={busy}
        />
      ) : null}
    </div>
  );
  if (!workspace) return <div className="border-b border-border">{body}</div>;
  return (
    <Dialog open onOpenChange={setWorkspace}>
      <DialogPopup className="max-w-2xl">
        <DialogPanel>{body}</DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}
