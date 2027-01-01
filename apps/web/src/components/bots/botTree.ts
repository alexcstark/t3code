import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { isThreadWorking } from "@t3tools/client-runtime/state/thread-inbox";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { hasUnseenCompletion } from "../Sidebar.logic";

export interface BotTreeNode {
  readonly thread: EnvironmentThreadShell;
  readonly key: string;
  readonly children: readonly BotTreeNode[];
}

export type BotSubtreeAttention = "needs-you" | "failed" | "working" | "unread" | "idle";

export interface BotSubtreeStatusSummary {
  readonly totalCount: number;
  readonly needsYouCount: number;
  readonly failedCount: number;
  readonly workingCount: number;
  readonly unreadCount: number;
  readonly highest: BotSubtreeAttention;
}

export function botTreeKey(thread: Pick<EnvironmentThreadShell, "environmentId" | "id">): string {
  return scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
}

export function botNeedsYou(thread: EnvironmentThreadShell): boolean {
  return Boolean(
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest ||
    thread.hasActionableProposedPlan ||
    (thread.pendingGuestMessageCount ?? 0) > 0,
  );
}

/**
 * Resolves a Git `parent` definition ID to a unique active bot thread in the same environment.
 * Prefers a unique match from the same Git repository and branch before falling back to any
 * unique bot with that definition ID in the same environment.
 */
export function resolveGitParentBotThreadId(input: {
  readonly shells: readonly EnvironmentThreadShell[];
  readonly environmentId: EnvironmentId;
  readonly repoProjectId: ProjectId;
  readonly branch: string;
  readonly parentDefinitionId: string | undefined;
  readonly selfThreadId?: ThreadId | undefined;
}): ThreadId | undefined {
  if (!input.parentDefinitionId) return undefined;
  const envMatches = input.shells.filter(
    (shell) =>
      shell.environmentId === input.environmentId &&
      shell.id !== input.selfThreadId &&
      shell.archivedAt === null &&
      shell.deletedAt === null &&
      shell.bot?.source?.id === input.parentDefinitionId,
  );
  if (envMatches.length === 0) return undefined;
  const exactRepoMatches = envMatches.filter(
    (shell) =>
      shell.bot?.source?.projectId === input.repoProjectId &&
      shell.bot?.source?.branch === input.branch,
  );
  if (exactRepoMatches.length === 1) return exactRepoMatches[0]!.id;
  if (exactRepoMatches.length > 1) return undefined;
  return envMatches.length === 1 ? envMatches[0]!.id : undefined;
}

function resolveParentKeyMap(bots: readonly EnvironmentThreadShell[]): Map<string, string | null> {
  const byKey = new Map<string, EnvironmentThreadShell>();
  for (const bot of bots) {
    byKey.set(botTreeKey(bot), bot);
  }

  // Group listed bots by (environmentId, source.id) for O(1) Git parent fallback.
  const byEnvAndSourceId = new Map<string, EnvironmentThreadShell[]>();
  for (const bot of bots) {
    const sourceId = bot.bot?.source?.id;
    if (!sourceId) continue;
    const bucketKey = `${bot.environmentId}\0${sourceId}`;
    const bucket = byEnvAndSourceId.get(bucketKey);
    if (bucket) bucket.push(bot);
    else byEnvAndSourceId.set(bucketKey, [bot]);
  }

  const parentKeyByKey = new Map<string, string | null>();
  for (const bot of bots) {
    const selfKey = botTreeKey(bot);
    let parentKey: string | null = null;
    const explicitParentId = bot.bot?.parentBotThreadId;
    if (explicitParentId !== undefined) {
      const candidateKey = scopedThreadKey(scopeThreadRef(bot.environmentId, explicitParentId));
      if (candidateKey !== selfKey && byKey.has(candidateKey)) {
        parentKey = candidateKey;
      }
    } else {
      const source = bot.bot?.source;
      if (source?.parent && source.parent !== source.id) {
        const candidates = (
          byEnvAndSourceId.get(`${bot.environmentId}\0${source.parent}`) ?? []
        ).filter((candidate) => candidate.id !== bot.id);
        const exactRepoMatches = candidates.filter(
          (candidate) =>
            candidate.bot?.source?.projectId === source.projectId &&
            candidate.bot?.source?.branch === source.branch,
        );
        const matched =
          exactRepoMatches.length === 1
            ? exactRepoMatches[0]
            : exactRepoMatches.length === 0 && candidates.length === 1
              ? candidates[0]
              : undefined;
        if (matched) {
          parentKey = botTreeKey(matched);
        }
      }
    }
    parentKeyByKey.set(selfKey, parentKey);
  }

  // Defensively break any cycle by clearing the closing edge so every bot stays reachable.
  for (const bot of bots) {
    const startKey = botTreeKey(bot);
    const path = new Set<string>([startKey]);
    let prevKey = startKey;
    let currentKey = parentKeyByKey.get(startKey) ?? null;
    while (currentKey !== null) {
      if (path.has(currentKey)) {
        parentKeyByKey.set(prevKey, null);
        break;
      }
      path.add(currentKey);
      prevKey = currentKey;
      currentKey = parentKeyByKey.get(currentKey) ?? null;
    }
  }

  return parentKeyByKey;
}

/**
 * Builds a forest of persistent bots preserving sibling order from `bots`.
 * Resolves parents via `parentBotThreadId`, falling back to Git `source.parent` matching a unique
 * listed bot in the same environment. Orphans are promoted to root and cycles are broken so no
 * bot is ever hidden.
 */
export function buildBotTree(bots: readonly EnvironmentThreadShell[]): readonly BotTreeNode[] {
  if (bots.length === 0) return [];
  const parentKeyByKey = resolveParentKeyMap(bots);
  const childrenByKey = new Map<string, EnvironmentThreadShell[]>();
  const rootThreads: EnvironmentThreadShell[] = [];

  for (const bot of bots) {
    const key = botTreeKey(bot);
    const parentKey = parentKeyByKey.get(key) ?? null;
    if (parentKey === null) {
      rootThreads.push(bot);
      continue;
    }
    const list = childrenByKey.get(parentKey);
    if (list) list.push(bot);
    else childrenByKey.set(parentKey, [bot]);
  }

  const materialize = (thread: EnvironmentThreadShell): BotTreeNode => {
    const key = botTreeKey(thread);
    const childThreads = childrenByKey.get(key) ?? [];
    return {
      thread,
      key,
      children: childThreads.map(materialize),
    };
  };

  return rootThreads.map(materialize);
}

export function findBotTreeNode(
  roots: readonly BotTreeNode[],
  targetKey: string,
): BotTreeNode | null {
  for (const node of roots) {
    if (node.key === targetKey) return node;
    const found = findBotTreeNode(node.children, targetKey);
    if (found !== null) return found;
  }
  return null;
}

export function resolveParentBot(
  bots: readonly EnvironmentThreadShell[],
  environmentId: EnvironmentId,
  threadId: ThreadId,
): EnvironmentThreadShell | null {
  const parentKeyByKey = resolveParentKeyMap(bots);
  const selfKey = scopedThreadKey(scopeThreadRef(environmentId, threadId));
  const parentKey = parentKeyByKey.get(selfKey) ?? null;
  if (parentKey === null) return null;
  return bots.find((bot) => botTreeKey(bot) === parentKey) ?? null;
}

function subtreeContainsKey(node: BotTreeNode, targetKey: string | null): boolean {
  if (targetKey === null) return false;
  if (node.key === targetKey) return true;
  return node.children.some((child) => subtreeContainsKey(child, targetKey));
}

export function visibleBotChildren(
  node: BotTreeNode,
  expandedByKey: Readonly<Record<string, boolean>>,
  activeKey: string | null,
): readonly BotTreeNode[] {
  if (node.children.length === 0) return [];
  if (expandedByKey[node.key] === true) return node.children;
  if (activeKey === null) return [];
  return node.children.filter((child) => subtreeContainsKey(child, activeKey));
}

/**
 * Computes the exact visible sidebar traversal order for bots, revealing the active branch even
 * when an ancestor lead bot is collapsed.
 */
export function flattenVisibleBots(
  roots: readonly BotTreeNode[],
  expandedByKey: Readonly<Record<string, boolean>>,
  activeKey: string | null,
): EnvironmentThreadShell[] {
  const result: EnvironmentThreadShell[] = [];
  const visit = (nodes: readonly BotTreeNode[]) => {
    for (const node of nodes) {
      result.push(node.thread);
      const children = visibleBotChildren(node, expandedByKey, activeKey);
      if (children.length > 0) visit(children);
    }
  };
  visit(roots);
  return result;
}

/**
 * Rolls up descendant attention states for a collapsed lead bot row.
 * Precedence: needs-you > failed > working > unread > idle.
 */
export function summarizeSubtreeStatus(
  children: readonly BotTreeNode[],
  staleEnvironmentIds?: ReadonlySet<EnvironmentId>,
): BotSubtreeStatusSummary {
  let totalCount = 0;
  let needsYouCount = 0;
  let failedCount = 0;
  let workingCount = 0;
  let unreadCount = 0;

  const visit = (nodes: readonly BotTreeNode[]) => {
    for (const node of nodes) {
      totalCount += 1;
      const { thread } = node;
      const working = isThreadWorking(thread);
      const stale = staleEnvironmentIds?.has(thread.environmentId) === true;
      if (botNeedsYou(thread)) {
        needsYouCount += 1;
      } else if (working) {
        if (!stale) workingCount += 1;
      } else if (!thread.bot?.paused) {
        if (thread.latestRun?.status === "failed") {
          failedCount += 1;
        } else if (hasUnseenCompletion(thread)) {
          unreadCount += 1;
        }
      }
      if (node.children.length > 0) visit(node.children);
    }
  };

  visit(children);

  const highest: BotSubtreeAttention =
    needsYouCount > 0
      ? "needs-you"
      : failedCount > 0
        ? "failed"
        : workingCount > 0
          ? "working"
          : unreadCount > 0
            ? "unread"
            : "idle";

  return {
    totalCount,
    needsYouCount,
    failedCount,
    workingCount,
    unreadCount,
    highest,
  };
}

/**
 * Returns the ThreadIds of all strict descendants of `(environmentId, threadId)` so parent bot
 * pickers can exclude both self and descendants to prevent cycles.
 */
export function descendantBotIds(
  bots: readonly EnvironmentThreadShell[],
  environmentId: EnvironmentId,
  threadId: ThreadId,
): Set<ThreadId> {
  const roots = buildBotTree(bots);
  const selfKey = scopedThreadKey(scopeThreadRef(environmentId, threadId));
  const target = findBotTreeNode(roots, selfKey);
  const descendants = new Set<ThreadId>();
  if (target === null) return descendants;

  const collect = (nodes: readonly BotTreeNode[]) => {
    for (const node of nodes) {
      if (node.thread.environmentId === environmentId) {
        descendants.add(node.thread.id);
      }
      if (node.children.length > 0) collect(node.children);
    }
  };
  collect(target.children);
  return descendants;
}
