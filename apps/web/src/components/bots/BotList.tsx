import { useBotResult } from "./useBotResult";
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { type EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { type ScopedThreadRef } from "@t3tools/contracts/environment";
import { Tooltip, TooltipTrigger, TooltipPopup } from "../ui/tooltip";
import { useGT } from "gt-react";
import { ChevronDown, ChevronRight, CircleDashed, Plus } from "lucide-react";
import { useState } from "react";
import { useEnvironmentSettings } from "~/hooks/useSettings";
import { cn, newThreadId, randomUUID } from "~/lib/utils";
import { useManagedPolicy } from "~/state/managedPolicy";
import { useAtomCommand } from "~/state/use-atom-command";
import { orchestrationEnvironment } from "~/state/orchestration";
import { CommandId } from "@t3tools/contracts/baseSchemas";
import { serverEnvironment, EMPTY_SERVER_PROVIDERS } from "~/state/server";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { hasUnseenCompletion } from "@t3tools/client-runtime/state/thread-status";
import { scheduledTaskDefaultModel } from "@t3tools/client-runtime/scheduled-task-model";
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
import { BotAvatar, BotFields } from "./BotAvatar";

interface Navigation {
  readonly environmentLabels: ReadonlyMap<EnvironmentId, string>;
  readonly onOpen: (ref: ScopedThreadRef) => void;
}

function BotStatus({ thread }: { thread: EnvironmentThreadShell }) {
  const gt = useGT();
  if (
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest ||
    thread.hasActionableProposedPlan ||
    (thread.pendingGuestMessageCount ?? 0) > 0
  )
    return (
      <span className="flex items-center gap-1.5 text-warning-foreground">
        <span className="hidden size-1.5 rounded-full bg-current @3xs/bots:block" />
        {gt`Needs you`}
      </span>
    );
  if (isThreadWorking(thread))
    return (
      <span className="flex items-center gap-1 text-info-foreground">
        <CircleDashed size={13} />
        {gt`Working`}
      </span>
    );
  if (thread.bot?.paused) return gt`Paused`;
  if (thread.latestRun?.status === "failed")
    return <span className="text-destructive">{gt`Failed`}</span>;
  if (hasUnseenCompletion(thread))
    return <span className="size-2 rounded-full bg-primary" role="img" aria-label={gt`Unread`} />;
  return gt`Idle`;
}

export function BotList({
  bots,
  activeKey,
  onOpen,
  onNew,
  onContextMenu,
  environmentLabels,
  canCreate,
}: Navigation & {
  bots: readonly EnvironmentThreadShell[];
  activeKey: string | null;
  onNew: () => void;
  canCreate: boolean;
  onContextMenu: (ref: ScopedThreadRef, position: { x: number; y: number }) => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(true);
  return (
    <section
      className="@container/bots mb-2 shrink-0 border-b border-sidebar-border pb-2"
      aria-label={gt`Bots`}
    >
      <div className="mb-1 flex items-center justify-between px-1.5 text-xs text-sidebar-muted-foreground">
        <button
          type="button"
          className="flex flex-1 items-center gap-1.5 py-1.5 text-left font-medium hover:text-sidebar-foreground"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {gt`Bots`}
          {open ? null : <span>{bots.length}</span>}
        </button>
        {canCreate ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={gt`New bot`}
            title={gt`New bot`}
            onClick={onNew}
          >
            <Plus />
          </Button>
        ) : null}
      </div>
      {open
        ? bots.map((thread) => {
            const ref = scopeThreadRef(thread.environmentId, thread.id);
            const key = scopedThreadKey(ref);
            return (
              <Tooltip key={key}>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      data-thread-key={key}
                      aria-current={activeKey === key ? "page" : undefined}
                      onClick={() => onOpen(ref)}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        onContextMenu(ref, { x: event.clientX, y: event.clientY });
                      }}
                      className={cn(
                        "flex h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm text-sidebar-foreground @3xs/bots:gap-2.5 @3xs/bots:px-2.5",
                        activeKey === key
                          ? "bg-sidebar-row-active light:ring-1 light:ring-inset light:ring-sidebar-border/70"
                          : "hover:bg-sidebar-row-hover",
                      )}
                    >
                      <BotAvatar index={thread.bot?.avatar ?? 0} />
                      <span className="min-w-0 flex-1 truncate tracking-tight @3xs/bots:tracking-normal">
                        {thread.title}
                      </span>
                      <span className="flex shrink-0 items-center text-2xs text-sidebar-muted-foreground">
                        <BotStatus thread={thread} />
                      </span>
                    </button>
                  }
                />
                <TooltipPopup side="right">
                  {thread.title} ·{" "}
                  {environmentLabels.get(thread.environmentId) ?? thread.environmentId}
                </TooltipPopup>
              </Tooltip>
            );
          })
        : null}
      {open && bots.length === 0 && canCreate ? (
        <button
          type="button"
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-sidebar-muted-foreground hover:bg-sidebar-row-hover"
          onClick={onNew}
        >
          <BotAvatar index={1} size={21} />
          {gt`Create a bot`}
        </button>
      ) : null}
    </section>
  );
}

function projectKey(project: Pick<EnvironmentProject, "environmentId" | "id">) {
  return `${project.environmentId}:${project.id}`;
}

export function BotSetup({
  thread,
  projects = [],
  preferred,
  onClose,
  onOpen,
  environmentLabels,
}: Partial<Navigation> & {
  thread: EnvironmentThreadShell | null;
  projects?: readonly EnvironmentProject[];
  preferred?: Pick<EnvironmentProject, "environmentId" | "id"> | null;
  onClose: () => void;
}) {
  const gt = useGT();
  const [choice, setChoice] = useState(() => {
    const initial =
      (preferred && projects.find((p) => projectKey(p) === projectKey(preferred))) || projects[0];
    return initial ? projectKey(initial) : null;
  });
  const project = projects.find((p) => projectKey(p) === choice);
  const environmentId = thread?.environmentId ?? project?.environmentId;
  const [name, setName] = useState(thread?.title ?? "");
  const [avatar, setAvatar] = useState(1);
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [id] = useState(newThreadId);
  const permitted = useEnvironmentScope(environmentId ?? null, AuthOrchestrationOperateScope);
  const create = useAtomCommand(orchestrationEnvironment.v2.dispatchCommand, {
    reportFailure: false,
  });
  const succeeded = useBotResult();
  const update = useOrchestrationCommand(threadEnvironment.updateMetadata);
  const label = (p: EnvironmentProject) =>
    `${p.title} · ${environmentLabels?.get(p.environmentId) ?? p.environmentId}`;
  const profile = { avatar, instructions: instructions.trim(), memories: [], paused: false };
  const target = thread?.id ?? id;
  const finish = () => {
    onClose();
    if (environmentId) onOpen?.(scopeThreadRef(environmentId, target));
  };
  const disabled = !permitted || !name.trim() || busy;
  const convert = async () => {
    if (!thread || !environmentId || disabled) return;
    setBusy(true);
    const result = await update({
      environmentId,
      input: {
        threadId: target,
        ...(name.trim() === thread.title ? {} : { title: name.trim() }),
        botUpdate: { expectedRevision: null, profile },
      },
    });
    setBusy(false);
    if (succeeded(result)) finish();
  };
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
    >
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{thread ? gt`Convert to bot` : gt`New bot`}</DialogTitle>
          <DialogDescription>
            {thread
              ? gt`Keep this conversation and give it a lasting role.`
              : gt`Start a persistent thread with its own instructions, memory, and routines.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="grid gap-4">
            <BotFields
              {...{ name, avatar, instructions }}
              onName={setName}
              onAvatar={setAvatar}
              onInstructions={setInstructions}
            />
            {!thread ? (
              <div className="grid gap-1.5 text-sm">
                {gt`Project`}
                <Select value={project ? projectKey(project) : null} onValueChange={setChoice}>
                  <SelectTrigger aria-label={gt`Project`}>
                    <SelectValue>{project ? label(project) : gt`Select a project`}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    {projects.map((p) => (
                      <SelectItem key={projectKey(p)} value={projectKey(p)} label={label(p)}>
                        {label(p)}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </div>
            ) : null}
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {gt`Cancel`}
          </Button>
          {thread ? (
            <Button disabled={disabled} onClick={() => void convert()}>
              {gt`Convert to bot`}
            </Button>
          ) : project && environmentId ? (
            <CreateBotButton
              project={project}
              disabled={disabled}
              onCreate={async (modelSelection) => {
                setBusy(true);
                const result = await create({
                  environmentId,
                  input: {
                    type: "thread.create",
                    commandId: CommandId.make(randomUUID()),
                    createdBy: "user",
                    creationSource: "web",
                    threadId: target,
                    projectId: project.id,
                    title: name.trim(),
                    modelSelection,
                    bot: profile,
                    branch: null,
                    worktreePath: null,
                    runtimeMode: "approval-required",
                    interactionMode: "default",
                  },
                });
                setBusy(false);
                if (succeeded(result)) finish();
              }}
            />
          ) : null}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function CreateBotButton({
  project,
  disabled,
  onCreate,
}: {
  project: EnvironmentProject;
  disabled: boolean;
  onCreate: (selection: EnvironmentThreadShell["modelSelection"]) => Promise<void>;
}) {
  const gt = useGT();
  const settings = useEnvironmentSettings(project.environmentId);
  const providers =
    useAtomValue(serverEnvironment.providersValueAtom(project.environmentId)) ??
    EMPTY_SERVER_PROVIDERS;
  const managedPolicy = useManagedPolicy(project.environmentId);
  const selection = scheduledTaskDefaultModel({ settings, providers, managedPolicy }, project);
  return selection ? (
    <Button disabled={disabled} onClick={() => void onCreate(selection)}>
      {gt`Create bot`}
    </Button>
  ) : (
    <p className="text-xs text-muted-foreground">{gt`Connect a provider to create a bot.`}</p>
  );
}
