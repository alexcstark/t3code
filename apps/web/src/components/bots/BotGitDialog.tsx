import { useAtomValue } from "@effect/atom-react";
import type {
  EnvironmentProject,
  ThreadStructureThread,
} from "@t3tools/client-runtime/state/models";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  BOT_MEMORY_LIMIT,
  importedBotMemories,
  ScheduledTaskId,
  type BotCatalog,
  type BotDefinition,
  type BotLink,
  type ModelSelection,
  type ScopedThreadRef,
  type ThreadBotProfile,
} from "@t3tools/contracts";
import { modelSelectionsEqual } from "@t3tools/shared/model";
import { useGT, useMessages } from "gt-react";
import { GitBranch, GitCommitHorizontal, Upload, Download } from "lucide-react";
import { useState } from "react";
import { newThreadId, randomUUID } from "~/lib/utils";
import { useComposerDraftStore } from "~/composerDraftStore";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { providerInstanceEntriesFor } from "~/providerInstances";
import { useProjects, useQuietThreadShells } from "~/state/entities";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "~/state/server";
import { threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { useEnvironment } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogPopup,
  DialogDescription,
  DialogPanel,
  DialogFooter,
} from "../ui/dialog";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { toastManager } from "../ui/toast";
import { BotAvatar } from "./BotAvatar";
import { useBotResult } from "./useBotResult";
import {
  botFileId,
  botForGit,
  formatBotModel,
  needsSecret,
  resolveImportedBotModel,
  scheduleForTask,
  tasksForRoutines,
} from "./botDefinition";
import { resolveGitParentBotThreadId } from "./botTree";
import { useBotModel } from "./useBotModel";

type RoutineSchedule = BotDefinition["routines"][number]["schedule"];

function WebhookSettings({
  schedule,
}: {
  schedule: Extract<RoutineSchedule, { type: "webhook" }>;
}) {
  const { type: _, ...settings } = schedule;
  return (
    <pre className="whitespace-pre-wrap wrap-anywhere font-mono text-xs text-muted-foreground">
      {JSON.stringify(settings, null, 2)}
    </pre>
  );
}

function DefinitionPreview({ definition }: { definition: BotDefinition }) {
  const gt = useGT();
  return (
    <div className="grid min-w-0 gap-2 rounded-lg border p-3 text-sm">
      <div className="flex items-center gap-2">
        <BotAvatar index={definition.avatar} />
        <strong className="truncate">{definition.name}</strong>
      </div>
      {definition.parent ? (
        <p className="text-xs text-muted-foreground">
          {gt("Parent bot: {parent}", { parent: definition.parent })}
        </p>
      ) : null}
      {definition.model ? (
        <div className="font-mono text-xs wrap-anywhere text-muted-foreground">
          {formatBotModel(definition.model)}
        </div>
      ) : null}
      {definition.instructionsFromGit ? (
        <div className="text-xs wrap-anywhere">
          <p>
            {gt(
              "Each run uses the latest instructions and shared memories from this branch. Only import from a branch you trust.",
            )}
          </p>
          {definition.instructionsFromGit.map((path) => (
            <div key={path} className="font-mono">
              {path}
            </div>
          ))}
        </div>
      ) : null}
      <p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">
        {definition.instructions || gt("No instructions yet.")}
      </p>
      {definition.memories.map((value) => (
        <p key={value} className="wrap-anywhere">
          • {value}
        </p>
      ))}
      {definition.routines.map((routine) => (
        <div className="grid gap-1 border-t pt-2" key={routine.id}>
          <strong className="wrap-anywhere">{routine.name}</strong>
          <span className="text-xs text-muted-foreground">
            {routine.schedule.type === "webhook"
              ? gt("On webhook")
              : routine.schedule.type === "fixed_time"
                ? [
                    routine.schedule.timeOfDay,
                    routine.schedule.timezone,
                    routine.schedule.weekdays?.join(", "),
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : routine.schedule.type === "cron"
                  ? [routine.schedule.expression, routine.schedule.timezone]
                      .filter(Boolean)
                      .join(" · ")
                  : gt("Every {minutes} minutes", { minutes: routine.schedule.everyMs / 60000 })}
            {routine.session ? " · " + gt("Fresh session") : ""}
          </span>
          {routine.schedule.type === "webhook" ? (
            <WebhookSettings schedule={routine.schedule} />
          ) : null}
          <p className="whitespace-pre-wrap wrap-anywhere text-muted-foreground">
            {routine.prompt}
          </p>
        </div>
      ))}
    </div>
  );
}

interface Props {
  project: EnvironmentProject;
  thread: ThreadStructureThread | null;
  close: () => void;
  openThread?: ((ref: ScopedThreadRef) => void) | undefined;
}

export default function BotGitDialog({ project, thread, close, openThread }: Props) {
  const gt = useGT();
  const { environmentId } = project;
  const storesZones =
    useEnvironment(environmentId)?.serverConfig?.environment.capabilities.scheduledTaskTimeZones ===
    true;
  const bot = thread?.bot;
  const link = bot?.link;
  const projects = useProjects().filter((p) => p.environmentId === environmentId);
  const shells = useQuietThreadShells();
  const [repository, setRepository] = useState<string | null>(
    link?.projectId ?? projects.find((p) => p.workspaceRoot.endsWith("/t4-bots"))?.id ?? project.id,
  );
  const repo = projects.find((p) => p.id === repository);
  const [branch, setBranch] = useState(link?.branch ?? "stark/bots");
  const [catalog, setCatalog] = useState<BotCatalog | null>(null);
  const [selected, setSelected] = useState<string | null>(link?.id ?? null);
  const [slug, setSlug] = useState(link?.id ?? botFileId(thread?.title ?? ""));
  const [chosen, setChosen] = useState(() => new Set(link?.sharedMemories ?? []));
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [id] = useState(newThreadId);
  const threadId = thread?.id ?? id;
  const model = useBotModel(project);
  const settings = useEnvironmentSettings(environmentId);
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS;
  const availableInstanceIds = new Set(
    providerInstanceEntriesFor(providers, settings, project.id)
      .filter((entry) => entry.enabled && entry.isAvailable)
      .map((entry) => entry.instanceId),
  );
  const list = useAtomCommand(serverEnvironment.listBotDefinitions);
  const publish = useAtomCommand(serverEnvironment.publishBotDefinition);
  const create = useOrchestrationCommand(threadEnvironment.create);
  const update = useOrchestrationCommand(threadEnvironment.updateMetadata);
  const setModelSelection = useOrchestrationCommand(threadEnvironment.setModelSelection);
  const upsert = useAtomCommand(serverEnvironment.upsertScheduledTask);
  const toggle = useAtomCommand(serverEnvironment.setScheduledTaskEnabled);
  const allowed = useAtomValue(
    serverEnvironment.publishBotDefinition.permissionAtom(environmentId),
  );
  const scheduleAllowed = useAtomValue(
    serverEnvironment.upsertScheduledTask.permissionAtom(environmentId),
  );
  const query = useEnvironmentQuery(
    serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
    useMessages(),
  );
  const succeeded = useBotResult();
  const tasks = (query.data?.tasks ?? []).filter((t) => t.threadId === threadId);
  const timezone = query.data?.timeZone;
  const remote = catalog?.entries.find((entry) => entry.definition.id === (bot ? slug : selected));
  const publishedParentId = bot?.parentBotThreadId
    ? shells.find(
        (shell) => shell.environmentId === environmentId && shell.id === bot.parentBotThreadId,
      )?.bot?.source?.id
    : bot?.link?.parent;
  const local =
    bot && thread && timezone
      ? botForGit({
          id: slug,
          parent: publishedParentId,
          name: thread.title,
          profile: bot,
          modelSelection: thread.modelSelection,
          selectedMemories: chosen,
          tasks,
          timezone,
        })
      : null;
  const importedModel = resolveImportedBotModel({
    definitionModel: remote?.definition.model,
    currentModel: thread?.modelSelection,
    fallbackModel: model,
    availableInstanceIds,
  });
  const linked = shells.find((shell) => {
    const source = shell.bot?.source;
    return (
      source &&
      shell.environmentId === environmentId &&
      shell.projectId === project.id &&
      source.projectId === repository &&
      source.branch === branch &&
      source.id === remote?.definition.id
    );
  });
  const stale = remote !== undefined && remote.blob !== link?.blob;
  // Older servers drop the routine's zone and would run it on their own clock.
  const wrongZone =
    !storesZones &&
    remote?.definition.routines.some(
      (r) =>
        (r.schedule.type === "fixed_time" || r.schedule.type === "cron") &&
        r.schedule.timezone !== timezone,
    );
  const memories = remote ? importedBotMemories(bot, remote.definition.memories) : [];
  const overflow = memories.length > BOT_MEMORY_LIMIT;
  const liveTasks = tasksForRoutines(remote?.definition.routines ?? [], link, tasks);
  const unsigned = (remote?.definition.routines ?? []).filter((routine) =>
    needsSecret(routine, liveTasks.get(routine.id)),
  );
  const missingSecret = unsigned.some((routine) => !secrets[routine.id]?.trim());
  const changedOrigin = link && catalog && link.origin !== catalog.origin;
  const loading = !timezone || busy || !!changedOrigin;
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    await action().finally(() => setBusy(false));
  };
  const load = async () => {
    if (!repo || !allowed) return;
    setCatalog(null);
    const result = await list({ environmentId, input: { cwd: repo.workspaceRoot, branch } });
    if (result._tag === "Failure") {
      succeeded(result);
      return;
    }
    setCatalog(result.value);
    setSelected(link?.id ?? result.value.entries[0]?.definition.id ?? null);
  };
  const finish = () => {
    close();
    openThread?.(scopeThreadRef(environmentId, threadId));
  };
  const save = async (
    profile: ThreadBotProfile,
    title?: string,
    initialModelSelection?: ModelSelection,
  ) => {
    if (thread && bot)
      return succeeded(
        await update({
          environmentId,
          input: {
            threadId,
            ...(title === undefined ? {} : { title }),
            botUpdate: { expectedRevision: bot.revision, profile },
          },
        }),
      );
    const createModel = initialModelSelection ?? model;
    if (!createModel || !title) return false;
    return succeeded(
      await create({
        environmentId,
        input: {
          threadId,
          projectId: project.id,
          title,
          modelSelection: createModel,
          bot: profile,
          branch: null,
          worktreePath: null,
          runtimeMode: "approval-required",
          interactionMode: "default",
        },
      }),
    );
  };
  const download = async () => {
    if (
      !repo ||
      !remote ||
      !catalog ||
      (!!remote.definition.instructionsFromGit && !catalog.branchExists) ||
      overflow ||
      wrongZone ||
      missingSecret ||
      loading ||
      (!thread && linked)
    )
      return;
    const { definition, blob } = remote;
    const modelSelection = importedModel.selection;
    if (!modelSelection) return;
    const applyImportedModel = Boolean(definition.model && !importedModel.missingProvider);
    const mappings: BotLink["routines"] = definition.routines.map((r) => ({
      id: r.id,
      taskId: liveTasks.get(r.id)?.id ?? ScheduledTaskId.make("scheduled-task:" + randomUUID()),
    }));
    // Switch the live thread's model before updating bot.link.blob so a busy-thread or provider
    // failure aborts cleanly without marking the bot up to date in Git.
    if (
      thread &&
      bot &&
      applyImportedModel &&
      !modelSelectionsEqual(thread.modelSelection, modelSelection)
    ) {
      const switched = succeeded(
        await setModelSelection({
          environmentId,
          input: { threadId, modelSelection },
        }),
      );
      if (!switched) return;
      useComposerDraftStore
        .getState()
        .setModelSelection(scopeThreadRef(environmentId, threadId), modelSelection, {
          replaceOptions: true,
        });
    }
    const resolvedParentBotThreadId =
      definition.parent !== undefined
        ? resolveGitParentBotThreadId({
            shells,
            environmentId,
            repoProjectId: repo.id,
            branch,
            parentDefinitionId: definition.parent,
            selfThreadId: thread?.id,
          })
        : bot?.link?.parent !== undefined
          ? undefined
          : bot?.parentBotThreadId;
    const saved = await save(
      {
        avatar: definition.avatar,
        instructions: definition.instructions,
        memories,
        paused: true,
        ...(resolvedParentBotThreadId ? { parentBotThreadId: resolvedParentBotThreadId } : {}),
        link: {
          projectId: repo.id,
          origin: catalog.origin,
          branch,
          id: definition.id,
          ...(definition.parent ? { parent: definition.parent } : {}),
          blob,
          sharedMemories: definition.memories,
          instructionsFromGit: definition.instructionsFromGit,
          routines: mappings,
        },
      },
      definition.name,
      modelSelection,
    );
    if (!saved) return;
    for (const previous of link?.routines ?? []) {
      if (
        !mappings.some((r) => r.taskId === previous.taskId) &&
        tasks.some((t) => t.id === previous.taskId && t.enabled)
      ) {
        if (
          !succeeded(
            await toggle({ environmentId, input: { id: previous.taskId, enabled: false } }),
          )
        ) {
          finish();
          return;
        }
      }
    }
    for (const [i, routine] of definition.routines.entries()) {
      const taskId = mappings[i]!.taskId;
      const previous = tasks.find((t) => t.id === taskId);
      const ok = succeeded(
        await upsert({
          environmentId,
          input: {
            id: taskId,
            ...(previous ? { requireExisting: true } : {}),
            projectId: project.id,
            threadId,
            threadMode: routine.session === "fresh" ? "fresh_session" : "continue",
            enabled: previous?.enabled ?? true,
            title: routine.name,
            prompt: routine.prompt,
            modelSelection: applyImportedModel
              ? modelSelection
              : (previous?.modelSelection ?? modelSelection),
            runtimeMode: previous?.runtimeMode ?? "approval-required",
            interactionMode: previous?.interactionMode ?? "default",
            workspaceStrategy: previous?.workspaceStrategy ?? { type: "root" },
            schedule: scheduleForTask(routine.schedule, secrets[routine.id]?.trim()),
          },
        }),
      );
      if (!ok) break;
    }
    finish();
  };
  const upload = async () => {
    if (!local || !catalog || !bot || !repo || stale || !allowed || loading) return;
    const result = await publish({
      environmentId,
      input: {
        cwd: repo.workspaceRoot,
        branch,
        origin: catalog.origin,
        base: catalog.base,
        blob: remote?.blob ?? null,
        definition: local.definition,
      },
    });
    if (result._tag === "Failure") {
      succeeded(result);
      setCatalog(null);
      return;
    }
    const saved = await save({
      avatar: bot.avatar,
      instructions: bot.instructions,
      memories: bot.memories,
      paused: bot.paused,
      ...(bot.parentBotThreadId ? { parentBotThreadId: bot.parentBotThreadId } : {}),
      link: {
        projectId: repo.id,
        origin: catalog.origin,
        id: slug,
        ...(local.definition.parent ? { parent: local.definition.parent } : {}),
        branch,
        blob: result.value.blob,
        sharedMemories: local.definition.memories,
        instructionsFromGit: local.definition.instructionsFromGit,
        routines: local.linked,
      },
    });
    toastManager.add({
      type: saved ? "success" : "warning",
      title: gt("Published to {branch}", { branch }),
      description: "bots/" + slug + ".md · " + result.value.commit.slice(0, 8),
    });
    close();
  };
  const disconnect = async () => {
    if (
      bot &&
      (await save({
        avatar: bot.avatar,
        paused: bot.paused,
        instructions: bot.instructions,
        memories: bot.memories,
        ...(bot.parentBotThreadId ? { parentBotThreadId: bot.parentBotThreadId } : {}),
      }))
    )
      close();
  };
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(next) => {
        if (!next && !busy) close();
      }}
    >
      <DialogPopup className={bot && catalog ? "max-w-3xl" : "max-w-lg"}>
        <DialogHeader>
          <DialogTitle>{bot ? gt("Manage in Git") : gt("Import from Git")}</DialogTitle>
          <DialogDescription>
            {gt("Working project: {project}", { project: project.title })}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="grid gap-4 text-sm">
            <div className="grid gap-2">
              <span>{gt("Bot repository")}</span>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <Select
                  value={repository}
                  disabled={busy || !!link}
                  onValueChange={(v) => {
                    setRepository(v);
                    setCatalog(null);
                  }}
                >
                  <SelectTrigger aria-label={gt("Bot repository")}>
                    <SelectValue>{repo?.title ?? gt("Select a project")}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id} label={p.title}>
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
                <div className="flex items-center gap-2">
                  <GitBranch size={16} />
                  <Input
                    aria-label={gt("Branch")}
                    disabled={busy || !!link}
                    value={branch}
                    onChange={(event) => {
                      setBranch(event.target.value);
                      setCatalog(null);
                    }}
                  />
                  <Button
                    variant="outline"
                    disabled={busy || !allowed || !repo || !branch.trim()}
                    onClick={() => void run(load)}
                  >
                    {gt("Load bots")}
                  </Button>
                </div>
              </div>
              <span className="truncate text-xs text-muted-foreground">
                {catalog?.origin ?? repo?.workspaceRoot?.split("/").slice(-2).join("/")}
                {catalog && link ? " · bots/" + link.id + ".md" : ""}
              </span>
              {changedOrigin ? (
                <p>{gt("The Git remote changed. Disconnect before linking another repository.")}</p>
              ) : null}
            </div>
            {catalog ? (
              <>
                {!catalog.branchExists ? (
                  <p className="text-muted-foreground">
                    {gt("Reading {base}. Publishing creates {branch}.", {
                      base: catalog.defaultBranch,
                      branch,
                    })}
                  </p>
                ) : null}
                {!bot ? (
                  catalog.entries.length ? (
                    <Select value={selected} disabled={busy} onValueChange={setSelected}>
                      <SelectTrigger aria-label={gt("Bot file")}>
                        <SelectValue>
                          {remote ? "bots/" + remote.definition.id + ".md" : gt("Bot file")}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectPopup>
                        {catalog.entries.map(({ definition: d }) => (
                          <SelectItem key={d.id} value={d.id} label={d.name}>
                            {d.name} · {d.id}.md
                          </SelectItem>
                        ))}
                      </SelectPopup>
                    </Select>
                  ) : (
                    <p>{gt("No bot files found in bots/.")}</p>
                  )
                ) : (
                  !link && (
                    <label className="grid gap-1.5">
                      {gt("Bot file")}
                      <span className="flex items-center gap-1 font-mono text-xs">
                        bots/
                        <Input
                          aria-label={gt("File ID")}
                          disabled={busy || !!link}
                          value={slug}
                          onChange={(event) => setSlug(event.target.value)}
                        />
                        .md
                      </span>
                    </label>
                  )
                )}
                <div className={local && remote ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>
                  {local && bot ? (
                    <div className="grid min-w-0 content-start gap-3">
                      <p className="text-xs text-muted-foreground">
                        {gt(
                          "Only checked memories are shared. Webhook URLs, signing secrets, history and one-time tasks stay local.",
                        )}
                      </p>
                      {bot.memories.map((memory) => (
                        <label key={memory} className="flex items-start gap-2">
                          <Checkbox
                            disabled={busy}
                            checked={chosen.has(memory)}
                            onCheckedChange={(checked) => {
                              const next = new Set(chosen);
                              if (checked) next.add(memory);
                              else next.delete(memory);
                              setChosen(next);
                            }}
                          />
                          <span className="min-w-0 wrap-anywhere">{memory}</span>
                        </label>
                      ))}
                      <div className="flex items-center gap-2 font-medium">
                        <Upload size={15} />
                        {gt("Publish preview")}
                      </div>
                      <DefinitionPreview definition={local.definition} />
                    </div>
                  ) : null}
                  {remote ? (
                    <div className="grid min-w-0 content-start gap-3">
                      <div className="flex items-center gap-2 font-medium">
                        <Download size={15} />
                        {gt("In Git")}
                      </div>
                      <DefinitionPreview definition={remote.definition} />
                      {stale && bot ? (
                        <p>
                          {link
                            ? gt(
                                "This file changed in Git. Import the new version before publishing.",
                              )
                            : gt("This ID is taken. Choose another file ID.")}
                        </p>
                      ) : null}
                      {(!bot || link) &&
                        unsigned.map((routine) => (
                          <label key={routine.id} className="grid gap-1.5">
                            {gt("Signing secret for {name}", { name: routine.name })}
                            <Input
                              type="password"
                              autoComplete="off"
                              disabled={busy}
                              value={secrets[routine.id] ?? ""}
                              onChange={(event) =>
                                setSecrets({ ...secrets, [routine.id]: event.target.value })
                              }
                            />
                          </label>
                        ))}
                      {importedModel.missingProvider ? (
                        <p className="text-xs text-muted-foreground">
                          {gt(
                            "Provider {provider} is unavailable on this server. Import will keep the local or default model.",
                            { provider: importedModel.missingProvider },
                          )}
                        </p>
                      ) : null}
                      {wrongZone ? (
                        <p>
                          {gt("Routine time zone differs from this server ({zone}).", {
                            zone: timezone ?? "…",
                          })}
                        </p>
                      ) : null}
                      {overflow ? (
                        <p>{gt("Remove some local memories before importing.")}</p>
                      ) : null}
                      {!bot || link ? (
                        <p className="text-xs text-muted-foreground">
                          {gt(
                            "Import replaces shared settings and pauses routines. Private memories and conversation history stay here.",
                          )}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
          {!thread && !importedModel.selection ? (
            <p>{gt("Connect a provider to create a bot.")}</p>
          ) : null}
        </DialogPanel>
        <DialogFooter>
          {link ? (
            <Button variant="ghost" disabled={busy} onClick={() => void run(disconnect)}>
              {gt("Disconnect")}
            </Button>
          ) : null}
          <Button variant="ghost" disabled={busy} onClick={close}>
            {gt("Cancel")}
          </Button>
          {!thread && linked ? (
            <Button
              onClick={() => {
                close();
                openThread?.(scopeThreadRef(environmentId, linked.id));
              }}
            >
              {gt("Open bot")}
            </Button>
          ) : remote && (!bot || link) ? (
            <Button
              variant={bot ? "outline" : "default"}
              disabled={
                loading ||
                (!!remote.definition.instructionsFromGit && !catalog?.branchExists) ||
                wrongZone ||
                overflow ||
                missingSecret ||
                !scheduleAllowed ||
                (!thread && !importedModel.selection)
              }
              onClick={() => void run(download)}
            >
              <Download />
              {gt("Import bot")}
            </Button>
          ) : null}
          {bot && catalog ? (
            <Button
              disabled={
                loading ||
                !allowed ||
                stale ||
                !local ||
                catalog.defaultBranch === branch ||
                !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug)
              }
              onClick={() => void run(upload)}
            >
              <GitCommitHorizontal />
              {gt("Commit & push")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
