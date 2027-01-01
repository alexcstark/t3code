import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "@effect/vitest";
import {
  botTreeKey,
  buildBotTree,
  descendantBotIds,
  flattenVisibleBots,
  resolveGitParentBotThreadId,
  resolveParentBot,
  summarizeSubtreeStatus,
  visibleBotChildren,
} from "./botTree";

const ENV_A = EnvironmentId.make("env:a");
const ENV_B = EnvironmentId.make("env:b");
const PROJECT_A = ProjectId.make("project:a");
const REPO_A = ProjectId.make("project:bots-repo");
const REPO_B = ProjectId.make("project:bots-repo-b");

function makeBot(
  id: string,
  options: {
    environmentId?: EnvironmentId;
    title?: string;
    parentBotThreadId?: ThreadId;
    paused?: boolean;
    source?: { projectId?: ProjectId; branch?: string; id: string; parent?: string };
    hasPendingApprovals?: boolean;
    hasPendingUserInput?: boolean;
    working?: boolean;
    failed?: boolean;
    unread?: boolean;
    archivedAt?: string | null;
    deletedAt?: string | null;
  } = {},
): EnvironmentThreadShell {
  const threadId = ThreadId.make(id);
  const environmentId = options.environmentId ?? ENV_A;
  const completedAt = "2026-12-31T12:00:00.000Z";
  return {
    id: threadId,
    environmentId,
    projectId: PROJECT_A,
    title: options.title ?? id,
    archivedAt: options.archivedAt ?? null,
    deletedAt: options.deletedAt ?? null,
    hasPendingApprovals: options.hasPendingApprovals ?? false,
    hasPendingUserInput: options.hasPendingUserInput ?? false,
    hasActionableProposedPlan: false,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    pendingBackgroundTasks: [],
    latestRun: options.working
      ? {
          id: "run:1",
          status: "running",
          requestedAt: completedAt,
          startedAt: completedAt,
          completedAt: null,
        }
      : options.failed
        ? {
            id: "run:1",
            status: "failed",
            requestedAt: completedAt,
            startedAt: completedAt,
            completedAt,
          }
        : options.unread
          ? {
              id: "run:1",
              status: "completed",
              requestedAt: completedAt,
              startedAt: completedAt,
              completedAt,
            }
          : null,
    runtime: options.working ? { status: "running" } : null,
    lastVisitedAt: options.unread ? "2026-12-31T11:00:00.000Z" : "2026-12-31T13:00:00.000Z",
    bot: {
      avatar: 1,
      paused: options.paused ?? false,
      ...(options.parentBotThreadId ? { parentBotThreadId: options.parentBotThreadId } : {}),
      ...(options.source
        ? {
            source: {
              projectId: options.source.projectId ?? REPO_A,
              branch: options.source.branch ?? "main",
              id: options.source.id,
              ...(options.source.parent ? { parent: options.source.parent } : {}),
            },
          }
        : {}),
    },
  } as unknown as EnvironmentThreadShell;
}

describe("botTree", () => {
  it("nests bots via parentBotThreadId across arbitrary depth while preserving sibling order", () => {
    const lead = makeBot("lead");
    const subA = makeBot("sub-a", { parentBotThreadId: lead.id });
    const subB = makeBot("sub-b", { parentBotThreadId: lead.id });
    const grand = makeBot("grand", { parentBotThreadId: subA.id });
    const standalone = makeBot("standalone");

    const roots = buildBotTree([lead, subA, subB, grand, standalone]);
    expect(roots.map((n) => n.thread.id)).toEqual([lead.id, standalone.id]);
    expect(roots[0]!.children.map((n) => n.thread.id)).toEqual([subA.id, subB.id]);
    expect(roots[0]!.children[0]!.children.map((n) => n.thread.id)).toEqual([grand.id]);
  });

  it("falls back to Git source.parent matching a unique listed bot in the same environment", () => {
    const sub = makeBot("sub", { source: { id: "validator", parent: "pm" } });
    const lead = makeBot("lead", { source: { id: "pm" } });

    // Even when sub appears before lead in the list, it nests under lead.
    const roots = buildBotTree([sub, lead]);
    expect(roots.map((n) => n.thread.id)).toEqual([lead.id]);
    expect(roots[0]!.children.map((n) => n.thread.id)).toEqual([sub.id]);
    expect(resolveParentBot([sub, lead], ENV_A, sub.id)?.id).toBe(lead.id);
  });

  it("prefers exact repo+branch match for source.parent and promotes ambiguous matches to root", () => {
    const leadRepoA = makeBot("lead-a", {
      source: { projectId: REPO_A, branch: "main", id: "pm" },
    });
    const leadRepoB = makeBot("lead-b", {
      source: { projectId: REPO_B, branch: "main", id: "pm" },
    });
    const subRepoA = makeBot("sub-a", {
      source: { projectId: REPO_A, branch: "main", id: "val", parent: "pm" },
    });

    const roots = buildBotTree([leadRepoA, leadRepoB, subRepoA]);
    expect(roots.map((n) => n.thread.id)).toEqual([leadRepoA.id, leadRepoB.id]);
    expect(roots[0]!.children.map((n) => n.thread.id)).toEqual([subRepoA.id]);

    // Two leads with identical repo+branch+id make fallback ambiguous -> promote to root.
    const dupLead = makeBot("lead-a-dup", {
      source: { projectId: REPO_A, branch: "main", id: "pm" },
    });
    const ambiguousRoots = buildBotTree([leadRepoA, dupLead, subRepoA]);
    expect(ambiguousRoots.map((n) => n.thread.id)).toEqual([leadRepoA.id, dupLead.id, subRepoA.id]);
  });

  it("promotes orphans to root and does not cross environment boundaries", () => {
    const orphan = makeBot("orphan", { parentBotThreadId: ThreadId.make("missing-parent") });
    const otherEnvLead = makeBot("lead", { environmentId: ENV_B, source: { id: "pm" } });
    const envASub = makeBot("sub", {
      environmentId: ENV_A,
      parentBotThreadId: otherEnvLead.id,
      source: { id: "val", parent: "pm" },
    });

    const roots = buildBotTree([orphan, otherEnvLead, envASub]);
    expect(roots.map((n) => n.thread.id)).toEqual([orphan.id, otherEnvLead.id, envASub.id]);
  });

  it("defensively breaks self-cycles, 2-cycles, and lollipop cycles without hiding any bot", () => {
    const self = makeBot("self", { parentBotThreadId: ThreadId.make("self") });
    const a = makeBot("a", { parentBotThreadId: ThreadId.make("b") });
    const b = makeBot("b", { parentBotThreadId: ThreadId.make("a") });
    const tail = makeBot("tail", { parentBotThreadId: a.id });

    const roots = buildBotTree([self, tail, a, b]);
    const allIds: ThreadId[] = [];
    const collect = (nodes: typeof roots) => {
      for (const node of nodes) {
        allIds.push(node.thread.id);
        collect(node.children);
      }
    };
    collect(roots);
    expect(new Set(allIds)).toEqual(new Set([self.id, tail.id, a.id, b.id]));
    expect(allIds).toHaveLength(4);
  });

  it("flattens visible bots with collapsed-by-default leads and reveals the active descendant branch", () => {
    const lead = makeBot("lead");
    const subA = makeBot("sub-a", { parentBotThreadId: lead.id });
    const subB = makeBot("sub-b", { parentBotThreadId: lead.id });
    const grand = makeBot("grand", { parentBotThreadId: subB.id });
    const other = makeBot("other");

    const roots = buildBotTree([lead, subA, subB, grand, other]);

    // Default collapsed: only top-level roots are visible.
    expect(flattenVisibleBots(roots, {}, null).map((t) => t.id)).toEqual([lead.id, other.id]);

    // Active deep descendant reveals its ancestor path only (not sibling subA).
    const grandKey = botTreeKey(grand);
    expect(flattenVisibleBots(roots, {}, grandKey).map((t) => t.id)).toEqual([
      lead.id,
      subB.id,
      grand.id,
      other.id,
    ]);
    expect(visibleBotChildren(roots[0]!, {}, grandKey).map((n) => n.thread.id)).toEqual([subB.id]);

    // Expanding lead reveals subA and subB (but grand remains collapsed unless subB is expanded or active).
    const leadKey = botTreeKey(lead);
    expect(flattenVisibleBots(roots, { [leadKey]: true }, null).map((t) => t.id)).toEqual([
      lead.id,
      subA.id,
      subB.id,
      other.id,
    ]);
  });

  it("rolls up subtree status with needs-you > failed > working > unread > idle precedence", () => {
    const lead = makeBot("lead");
    const idle = makeBot("idle", { parentBotThreadId: lead.id });
    const unread = makeBot("unread", { parentBotThreadId: lead.id, unread: true });
    const working = makeBot("working", { parentBotThreadId: lead.id, working: true });
    const failed = makeBot("failed", { parentBotThreadId: working.id, failed: true });
    const pausedFailed = makeBot("paused-failed", {
      parentBotThreadId: lead.id,
      paused: true,
      failed: true,
    });
    const needsYou = makeBot("needs-you", {
      parentBotThreadId: failed.id,
      hasPendingApprovals: true,
    });

    expect(summarizeSubtreeStatus(buildBotTree([lead, idle])[0]!.children)).toEqual({
      totalCount: 1,
      needsYouCount: 0,
      failedCount: 0,
      workingCount: 0,
      unreadCount: 0,
      highest: "idle",
    });

    expect(summarizeSubtreeStatus(buildBotTree([lead, idle, unread])[0]!.children).highest).toBe(
      "unread",
    );
    expect(summarizeSubtreeStatus(buildBotTree([lead, unread, working])[0]!.children).highest).toBe(
      "working",
    );
    expect(
      summarizeSubtreeStatus(
        buildBotTree([lead, unread, working])[0]!.children,
        new Set([working.environmentId]),
      ),
    ).toMatchObject({
      workingCount: 0,
      unreadCount: 1,
      highest: "unread",
    });

    // A stale bot parked on background work (idle runtime + unseen completed run) must not flip to unread.
    const backgroundWaiting = {
      ...makeBot("bg-wait", { parentBotThreadId: lead.id, unread: true }),
      runtime: {
        ...makeBot("bg-wait").runtime!,
        status: "idle" as const,
      },
    };
    expect(
      summarizeSubtreeStatus(
        buildBotTree([lead, backgroundWaiting])[0]!.children,
        new Set([backgroundWaiting.environmentId]),
      ),
    ).toMatchObject({
      workingCount: 0,
      unreadCount: 0,
      highest: "idle",
    });
    expect(
      summarizeSubtreeStatus(buildBotTree([lead, unread, working, failed])[0]!.children).highest,
    ).toBe("failed");

    const full = summarizeSubtreeStatus(
      buildBotTree([lead, idle, unread, working, failed, pausedFailed, needsYou])[0]!.children,
    );
    expect(full).toEqual({
      totalCount: 6,
      needsYouCount: 1,
      failedCount: 1,
      workingCount: 1,
      unreadCount: 1,
      highest: "needs-you",
    });
  });

  it("computes strict descendantBotIds including Git source.parent descendants", () => {
    const lead = makeBot("lead", { source: { id: "lead" } });
    const child = makeBot("child", { parentBotThreadId: lead.id, source: { id: "child" } });
    const grand = makeBot("grand", { source: { id: "grand", parent: "child" } });
    const other = makeBot("other");

    const all = [lead, child, grand, other];
    expect(descendantBotIds(all, ENV_A, lead.id)).toEqual(new Set([child.id, grand.id]));
    expect(descendantBotIds(all, ENV_A, child.id)).toEqual(new Set([grand.id]));
    expect(descendantBotIds(all, ENV_A, grand.id)).toEqual(new Set());
  });

  it("resolves Git parent definition IDs to unique active bots in the same environment", () => {
    const activeLead = makeBot("lead-1", {
      source: { projectId: REPO_A, branch: "main", id: "portfolio-manager" },
    });
    const archivedLead = makeBot("lead-archived", {
      archivedAt: "2026-12-31T00:00:00.000Z",
      source: { projectId: REPO_A, branch: "main", id: "portfolio-manager" },
    });
    const otherEnvLead = makeBot("lead-other-env", {
      environmentId: ENV_B,
      source: { projectId: REPO_A, branch: "main", id: "portfolio-manager" },
    });

    expect(
      resolveGitParentBotThreadId({
        shells: [activeLead, archivedLead, otherEnvLead],
        environmentId: ENV_A,
        repoProjectId: REPO_A,
        branch: "main",
        parentDefinitionId: "portfolio-manager",
      }),
    ).toBe(activeLead.id);

    // Excludes self.
    expect(
      resolveGitParentBotThreadId({
        shells: [activeLead],
        environmentId: ENV_A,
        repoProjectId: REPO_A,
        branch: "main",
        parentDefinitionId: "portfolio-manager",
        selfThreadId: activeLead.id,
      }),
    ).toBeUndefined();

    expect(scopedThreadKey(scopeThreadRef(ENV_A, activeLead.id))).toBe(botTreeKey(activeLead));
  });
});
