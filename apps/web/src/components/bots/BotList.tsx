import { useBotModel } from "./useBotModel";
import { useEnvironment } from "~/state/environments";
import { useBotResult } from "./useBotResult";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { useAtomValue } from "@effect/atom-react";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import {
  AuthOrchestrationOperateScope,
  AuthSourceControlWriteScope,
  type EnvironmentId,
  type ScopedThreadRef,
  type ThreadId,
} from "@t3tools/contracts";
import { Tooltip, TooltipTrigger, TooltipPopup } from "../ui/tooltip";
import { useGT } from "gt-react";
import { ChevronDown, ChevronRight, CircleDashed, Plus } from "lucide-react";
import { useState, lazy, Suspense } from "react";
import { cn, newThreadId } from "~/lib/utils";
import { useEnvironmentScope } from "~/state/session";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { hasUnseenCompletion } from "../Sidebar.logic";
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
import { staleShellEnvironmentIdsAtom, useEnvironmentShellStale } from "../../state/shell";
import { BotAvatar, BotFields } from "./BotAvatar";
import {
  botNeedsYou,
  buildBotTree,
  summarizeSubtreeStatus,
  visibleBotChildren,
  type BotSubtreeAttention,
  type BotTreeNode,
} from "./botTree";

const BotGitDialog = lazy(() => import("./BotGitDialog"));
const NONE_PARENT_BOT = "__none__";

interface Navigation {
  readonly environmentLabels: ReadonlyMap<EnvironmentId, string>;
  readonly onOpen: (ref: ScopedThreadRef) => void;
}

export function BotStatus({ thread }: { thread: EnvironmentThreadShell }) {
  const gt = useGT();
  const isShellStale = useEnvironmentShellStale(thread.environmentId);
  const working = isThreadWorking(thread);
  if (botNeedsYou(thread))
    return (
      <span className="flex items-center gap-1.5 text-warning-foreground">
        <span className="hidden size-1.5 rounded-full bg-current @3xs/bots:block" />
        {gt("Needs you")}
      </span>
    );
  if (!isShellStale && working)
    return (
      <span className="flex items-center gap-1 text-info-foreground">
        <CircleDashed size={13} />
        {gt("Working")}
      </span>
    );
  if (thread.bot?.paused) return gt("Paused");
  if (thread.latestRun?.status === "failed")
    return <span className="text-destructive">{gt("Failed")}</span>;
  // Do not turn a stale Working/background-waiting bot into Unread.
  if (!(isShellStale && working) && hasUnseenCompletion(thread))
    return <span className="size-2 rounded-full bg-primary" role="img" aria-label={gt("Unread")} />;
  return gt("Idle");
}

function attentionDotClass(attention: BotSubtreeAttention): string | null {
  switch (attention) {
    case "needs-you":
      return "bg-warning-foreground";
    case "failed":
      return "bg-destructive";
    case "working":
      return "bg-info-foreground";
    case "unread":
      return "bg-primary";
    case "idle":
      return null;
  }
}

function BotTreeRow({
  node,
  depth,
  activeKey,
  expandedById,
  onToggleExpanded,
  revealRef,
  onOpen,
  onContextMenu,
  environmentLabels,
}: Navigation & {
  node: BotTreeNode;
  depth: number;
  activeKey: string | null;
  expandedById: Readonly<Record<string, boolean>>;
  onToggleExpanded: (botKey: string, expanded: boolean) => void;
  revealRef: (row: HTMLElement | null, threadKey: string) => (() => void) | undefined;
  onContextMenu: (ref: ScopedThreadRef, position: { x: number; y: number }) => void;
}) {
  const gt = useGT();
  const { thread, key } = node;
  const ref = scopeThreadRef(thread.environmentId, thread.id);
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedById[key] === true;
  const visibleChildren = visibleBotChildren(node, expandedById, activeKey);
  const childrenListId = `bot-sub-bots-${key}`;
  const staleEnvironmentIds = useAtomValue(staleShellEnvironmentIdsAtom);
  const subtreeSummary =
    hasChildren && !isExpanded ? summarizeSubtreeStatus(node.children, staleEnvironmentIds) : null;
  const dotClass = subtreeSummary ? attentionDotClass(subtreeSummary.highest) : null;
  const toggleLabel = isExpanded
    ? gt("Hide sub-bots of {name}", { name: thread.title })
    : gt("Show sub-bots of {name}", { name: thread.title });

  return (
    <li>
      <div
        className={cn(
          "flex w-full items-center rounded-lg text-sm text-sidebar-foreground",
          depth > 0 ? "h-9" : "h-11",
          activeKey === key
            ? "bg-sidebar-row-active light:ring-1 light:ring-inset light:ring-sidebar-border/70"
            : "hover:bg-sidebar-row-hover",
        )}
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                ref={activeKey === key ? (row) => revealRef(row, key) : undefined}
                data-thread-key={key}
                aria-current={activeKey === key ? "page" : undefined}
                onClick={() => onOpen(ref)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  onContextMenu(ref, { x: event.clientX, y: event.clientY });
                }}
                className={cn(
                  "flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 text-left @3xs/bots:gap-2.5",
                  hasChildren
                    ? "rounded-l-lg pl-2 pr-1 @3xs/bots:pl-2.5"
                    : "rounded-lg px-2 @3xs/bots:px-2.5",
                )}
              >
                <BotAvatar index={thread.bot?.avatar ?? 0} size={depth > 0 ? 20 : 24} />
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
            {thread.title} · {environmentLabels.get(thread.environmentId) ?? thread.environmentId}
          </TooltipPopup>
        </Tooltip>
        {hasChildren ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={visibleChildren.length > 0 ? childrenListId : undefined}
                  aria-label={toggleLabel}
                  onClick={() => onToggleExpanded(key, !isExpanded)}
                  className="flex h-full shrink-0 cursor-pointer items-center gap-1 rounded-r-lg px-2 text-sidebar-muted-foreground hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {subtreeSummary ? (
                    <>
                      {dotClass ? (
                        <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden />
                      ) : null}
                      <span className="text-2xs tabular-nums" aria-hidden>
                        {subtreeSummary.totalCount}
                      </span>
                    </>
                  ) : null}
                  {isExpanded ? (
                    <ChevronDown size={14} aria-hidden />
                  ) : (
                    <ChevronRight size={14} aria-hidden />
                  )}
                </button>
              }
            />
            <TooltipPopup side="right">{toggleLabel}</TooltipPopup>
          </Tooltip>
        ) : null}
      </div>
      {visibleChildren.length > 0 ? (
        <ul
          id={childrenListId}
          role="list"
          className="ml-4 mt-0.5 flex flex-col gap-0.5 border-l border-sidebar-border/70 pl-2"
        >
          {visibleChildren.map((child) => (
            <BotTreeRow
              key={child.key}
              node={child}
              depth={depth + 1}
              activeKey={activeKey}
              expandedById={expandedById}
              onToggleExpanded={onToggleExpanded}
              revealRef={revealRef}
              onOpen={onOpen}
              onContextMenu={onContextMenu}
              environmentLabels={environmentLabels}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function BotList({
  bots,
  botTree,
  expandedById = {},
  onToggleExpanded,
  activeKey,
  revealRef,
  onOpen,
  onNew,
  onContextMenu,
  environmentLabels,
  canCreate,
}: Navigation & {
  bots: readonly EnvironmentThreadShell[];
  botTree?: readonly BotTreeNode[];
  expandedById?: Readonly<Record<string, boolean>>;
  onToggleExpanded?: (botKey: string, expanded: boolean) => void;
  activeKey: string | null;
  revealRef: (row: HTMLElement | null, threadKey: string) => (() => void) | undefined;
  onNew: () => void;
  canCreate: boolean;
  onContextMenu: (ref: ScopedThreadRef, position: { x: number; y: number }) => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(true);
  const [localExpanded, setLocalExpanded] = useState<Record<string, boolean>>({});
  const effectiveExpanded = onToggleExpanded ? expandedById : localExpanded;
  const handleToggleExpanded =
    onToggleExpanded ??
    ((botKey: string, expanded: boolean) =>
      setLocalExpanded((prev) => ({ ...prev, [botKey]: expanded })));
  const roots = botTree ?? buildBotTree(bots);

  return (
    <section
      className="@container/bots mb-2 shrink-0 border-b border-sidebar-border pb-2"
      aria-label={gt("Bots")}
    >
      <div className="mb-1 flex items-center justify-between px-1.5 text-xs text-sidebar-muted-foreground">
        <button
          type="button"
          className="flex flex-1 items-center gap-1.5 py-1.5 text-left font-medium hover:text-sidebar-foreground"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {gt("Bots")}
          {open ? null : <span>{bots.length}</span>}
        </button>
        {canCreate ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={gt("New bot")}
            title={gt("New bot")}
            onClick={onNew}
          >
            <Plus />
          </Button>
        ) : null}
      </div>
      {open && roots.length > 0 ? (
        <ul role="list" className="flex flex-col gap-0.5">
          {roots.map((node) => (
            <BotTreeRow
              key={node.key}
              node={node}
              depth={0}
              activeKey={activeKey}
              expandedById={effectiveExpanded}
              onToggleExpanded={handleToggleExpanded}
              revealRef={revealRef}
              onOpen={onOpen}
              onContextMenu={onContextMenu}
              environmentLabels={environmentLabels}
            />
          ))}
        </ul>
      ) : null}
      {open && bots.length === 0 && canCreate ? (
        <button
          type="button"
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-sidebar-muted-foreground hover:bg-sidebar-row-hover"
          onClick={onNew}
        >
          <BotAvatar index={1} size={21} />
          {gt("Create a bot")}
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
  bots = [],
  projects = [],
  preferred,
  onClose,
  onOpen,
  environmentLabels,
}: Partial<Navigation> & {
  thread: EnvironmentThreadShell | null;
  bots?: readonly EnvironmentThreadShell[];
  projects?: readonly EnvironmentProject[];
  preferred?: Pick<EnvironmentProject, "environmentId" | "id"> | null;
  onClose: () => void;
}) {
  const gt = useGT();
  const [gitOpen, setGitOpen] = useState(false);
  const [choice, setChoice] = useState(() => {
    const initial =
      (preferred && projects.find((p) => projectKey(p) === projectKey(preferred))) || projects[0];
    return initial ? projectKey(initial) : null;
  });
  const project = projects.find((p) => projectKey(p) === choice);
  const environmentId = thread?.environmentId ?? project?.environmentId;
  const gitEnabled =
    useEnvironment(environmentId ?? null)?.serverConfig?.environment.capabilities.botDefinitions ===
    true;
  const canUseGit = useEnvironmentScope(environmentId ?? null, AuthSourceControlWriteScope);
  const [name, setName] = useState(thread?.title ?? "");
  const [avatar, setAvatar] = useState(1);
  const [instructions, setInstructions] = useState("");
  const [parentBotThreadId, setParentBotThreadId] = useState<ThreadId | null>(null);
  const [busy, setBusy] = useState(false);
  const [id] = useState(newThreadId);
  const permitted = useEnvironmentScope(environmentId ?? null, AuthOrchestrationOperateScope);
  const create = useOrchestrationCommand(threadEnvironment.create);
  const succeeded = useBotResult();
  const update = useOrchestrationCommand(threadEnvironment.updateMetadata);
  const label = (p: EnvironmentProject) =>
    `${p.title} · ${environmentLabels?.get(p.environmentId) ?? p.environmentId}`;
  const parentCandidates = bots.filter(
    (candidate) =>
      candidate.environmentId === environmentId &&
      candidate.id !== thread?.id &&
      candidate.archivedAt === null &&
      candidate.deletedAt === null,
  );
  const selectedParent =
    parentCandidates.find((candidate) => candidate.id === parentBotThreadId) ?? null;
  const profile = {
    avatar,
    instructions: instructions.trim(),
    memories: [],
    paused: false,
    ...(selectedParent ? { parentBotThreadId: selectedParent.id } : {}),
  };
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
  if (gitOpen && project)
    return (
      <Suspense fallback={null}>
        <BotGitDialog project={project} thread={null} close={onClose} openThread={onOpen} />
      </Suspense>
    );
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
          <DialogTitle>{thread ? gt("Convert to bot") : gt("New bot")}</DialogTitle>
          <DialogDescription>
            {thread
              ? gt("Keep this conversation and give it a lasting role.")
              : gt("Start a persistent thread with its own instructions, memory, and routines.")}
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
            {parentCandidates.length > 0 ? (
              <div className="grid gap-1.5 text-sm">
                {gt("Parent bot")}
                <Select
                  value={selectedParent ? selectedParent.id : NONE_PARENT_BOT}
                  onValueChange={(value) =>
                    setParentBotThreadId(
                      !value || value === NONE_PARENT_BOT ? null : (value as ThreadId),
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
                        key={scopedThreadKey(scopeThreadRef(candidate.environmentId, candidate.id))}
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
            {!thread ? (
              <div className="grid gap-1.5 text-sm">
                {gt("Project")}
                <Select value={project ? projectKey(project) : null} onValueChange={setChoice}>
                  <SelectTrigger aria-label={gt("Project")}>
                    <SelectValue>{project ? label(project) : gt("Select a project")}</SelectValue>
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
          {!thread && project && permitted && gitEnabled && canUseGit ? (
            <Button variant="outline" disabled={busy} onClick={() => setGitOpen(true)}>
              {gt("Import from Git")}
            </Button>
          ) : null}
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {gt("Cancel")}
          </Button>
          {thread ? (
            <Button disabled={disabled} onClick={() => void convert()}>
              {gt("Convert to bot")}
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
  const selection = useBotModel(project);
  return selection ? (
    <Button disabled={disabled} onClick={() => void onCreate(selection)}>
      {gt("Create bot")}
    </Button>
  ) : (
    <p className="text-xs text-muted-foreground">{gt("Connect a provider to create a bot.")}</p>
  );
}
