import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { readyBotPullRequests } from "@t3tools/client-runtime/thread-pull-requests";
import type { EnvironmentId, ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useState } from "react";

import { useOpenPrLink } from "~/lib/openPullRequestLink";
import { cn } from "~/lib/utils";
import {
  PULL_REQUEST_ROW_CLASS,
  PullRequestRowGlyph,
  PullRequestRowLines,
} from "../pullRequest/PullRequestListRow";
import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

export function ReadyBotReviews({
  bots,
  onOpen,
  environmentLabels,
}: {
  bots: readonly EnvironmentThreadShell[];
  onOpen: (ref: ScopedThreadRef) => void;
  environmentLabels: ReadonlyMap<EnvironmentId, string>;
}) {
  const gt = useGT();
  const openPrLink = useOpenPrLink();
  const [expanded, setExpanded] = useState(true);
  const reviews = readyBotPullRequests(bots);
  if (reviews.length === 0) return null;
  const label = gt("Ready for review");
  return (
    <section className="mb-1 shrink-0" aria-label={label}>
      <CollapsibleSectionHeader
        expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        tone="accent"
        accessory={<span className="tabular-nums">{reviews.length}</span>}
      >
        {label}
      </CollapsibleSectionHeader>
      {expanded ? (
        <div className="max-h-[30vh] overflow-y-auto">
          {reviews.map(({ key, thread, link }) => {
            const ref = scopeThreadRef(thread.environmentId, thread.id);
            return (
              <Tooltip key={key}>
                <TooltipTrigger
                  render={
                    <a
                      href={link.url}
                      onClick={(event) => {
                        if (openPrLink(event, link.url, ref)) onOpen(ref);
                      }}
                      className={cn(
                        PULL_REQUEST_ROW_CLASS,
                        "px-2 text-sidebar-foreground hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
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
                <TooltipPopup side="right">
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
