import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { useNavigate } from "@tanstack/react-router";
import { readyBotPullRequests } from "@t3tools/client-runtime/thread-pull-requests";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { createContext, useContext, useState, type ReactNode } from "react";

import { createWindowThreadFilter, useDesktopWindowLayoutStore } from "~/desktopWindowLayout";
import { useQuietThreadShells, useDelegatedUnderParent } from "~/state/entities";
import { useEnvironmentIdentities } from "~/state/environments";
import { useRightPanelStore } from "~/rightPanelStore";
import { buildThreadRouteParams } from "~/threadRoutes";
import { filterSidebarV2VisibleThreads, useSnoozeWakeClock } from "../Sidebar.logic";
import { isListedBot, useSidebarProjectScope } from "../sidebar/SidebarProjectScope";
import { useOpenPrLink } from "~/lib/openPullRequestLink";
import { cn } from "~/lib/utils";
import {
  PULL_REQUEST_ROW_CLASS,
  PullRequestRowGlyph,
  PullRequestRowLines,
} from "../pullRequest/PullRequestListRow";
import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

const ReadyReviews = createContext<ReturnType<typeof readyBotPullRequests>>([]);

export function ReadyBotReviewsProvider({ children }: { children: ReactNode }) {
  const { projectKeyByProjectRef, chosenScopeProjectKeys } = useSidebarProjectScope();
  const view = useDesktopWindowLayoutStore((state) => state.view);
  const delegated = useDelegatedUnderParent();
  const inWindow = createWindowThreadFilter({
    view,
    projectKeyByProjectRef,
    scopedProjectKeys: chosenScopeProjectKeys,
  });
  const bots = useQuietThreadShells().filter(
    (thread) => thread.bot && thread.pullRequests.length > 0,
  );
  const now = new Date(useSnoozeWakeClock(bots)).toISOString();
  const visible = filterSidebarV2VisibleThreads(bots, chosenScopeProjectKeys, delegated);
  const reviews = readyBotPullRequests(
    visible.filter(
      (thread) =>
        isListedBot(thread, now) &&
        (!inWindow ||
          inWindow(
            scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)),
            `${thread.environmentId}:${thread.projectId}`,
            true,
          )),
    ),
  );
  return <ReadyReviews.Provider value={reviews}>{children}</ReadyReviews.Provider>;
}

export function useReadyBotReviewCount() {
  return useContext(ReadyReviews).length;
}

export function ReadyBotReviews({ threadRef }: { threadRef: ScopedThreadRef }) {
  const reviews = useContext(ReadyReviews);
  if (reviews.length === 0) return null;
  return <ReviewList reviews={reviews} threadRef={threadRef} />;
}

function ReviewList({
  reviews,
  threadRef,
}: {
  reviews: ReturnType<typeof readyBotPullRequests>;
  threadRef: ScopedThreadRef;
}) {
  const navigate = useNavigate();
  const environments = useEnvironmentIdentities();
  const environmentLabels = new Map(environments.map((env) => [env.environmentId, env.label]));
  const gt = useGT();
  const openPrLink = useOpenPrLink();
  const [expanded, setExpanded] = useState(true);
  const label = gt("Ready for review", {
    $context: "section heading for pull requests awaiting review",
  });
  return (
    <section className="border-b border-border/65 p-2" aria-label={label}>
      <CollapsibleSectionHeader
        expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        tone="accent"
        variant="panel"
        accessory={<span className="tabular-nums">{reviews.length}</span>}
      >
        {label}
      </CollapsibleSectionHeader>
      {expanded ? (
        <div data-thread-details-pr-list className="max-h-[30vh] overflow-y-auto">
          {reviews.map(({ key, thread, link }) => {
            const ref = scopeThreadRef(thread.environmentId, thread.id);
            return (
              <Tooltip key={key}>
                <TooltipTrigger
                  render={
                    <a
                      href={link.url}
                      onClick={(event) => {
                        if (!openPrLink(event, link.url, ref)) return;
                        useRightPanelStore
                          .getState()
                          .setThreadPanelOpen(threadRef, "popover", false);
                        void navigate({
                          to: "/$environmentId/$threadId",
                          params: buildThreadRouteParams(ref),
                        });
                      }}
                      className={cn(
                        PULL_REQUEST_ROW_CLASS,
                        "px-2.5 text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      )}
                    />
                  }
                >
                  <PullRequestRowGlyph state="open" isDraft={false} />
                  <PullRequestRowLines
                    number={null}
                    title={link.repository}
                    status={<span className="font-mono text-xs">#{link.number}</span>}
                    meta={<span className="truncate">{link.snapshot?.title}</span>}
                  />
                </TooltipTrigger>
                <TooltipPopup side="left">
                  {link.snapshot?.title}
                  <br />
                  {thread.title} ·{" "}
                  {environmentLabels.get(thread.environmentId) ?? thread.environmentId}
                </TooltipPopup>
              </Tooltip>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
