import { T, useGT, useMessages } from "gt-react";
import { useAtomValue } from "@effect/atom-react";
import {
  providerCapacityActivityLabel,
  rankProviderCapacity,
  scheduleProviderCapacityExpiry,
} from "@t3tools/client-runtime/state/provider-capacity";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { GaugeIcon } from "lucide-react";
import { useEffect, useReducer } from "react";

import type { ProviderInstanceEntry } from "../../providerInstances";
import { providerCapacityEnvironmentsAtom } from "../../state/providerCapacity";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";

/** The picker's opening pane ranks capacity by provider account. */
export function ModelPickerCapacity(props: {
  readonly environmentId: EnvironmentId;
  readonly currentThreadId?: ThreadId | null;
  readonly entries: readonly ProviderInstanceEntry[];
  readonly onSelectInstance: (instanceId: ProviderInstanceId, additive: boolean) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [capacityNow, refreshCapacityNow] = useReducer(
    (_previous: number) => Date.now(),
    undefined,
    Date.now,
  );
  const environments = useAtomValue(providerCapacityEnvironmentsAtom);
  const capacity = rankProviderCapacity({
    environmentId: props.environmentId,
    currentThreadId: props.currentThreadId ?? null,
    providers: props.entries.map((entry) => entry.snapshot),
    environments,
    now: capacityNow,
    resolve: messages,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- schedules the next provider quota expiry and cancels its timer on unmount
  useEffect(() => scheduleProviderCapacityExpiry(capacity, refreshCapacityNow), [capacity]);
  if (capacity.length === 0) return null;

  return (
    <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
      <div className="flex items-center gap-2 px-2 pt-1 text-xs font-medium">
        <GaugeIcon className="size-3.5" aria-hidden="true" />
        <T>Provider capacity</T>
      </div>
      <p className="px-2 pb-1 text-3xs text-muted-foreground">
        <T>Most remaining first · activity across your T3 environments</T>
      </p>
      {capacity.map((item) => {
        const displayName =
          props.entries.find((entry) => entry.instanceId === item.provider.instanceId)
            ?.displayName ?? String(item.provider.instanceId);
        return (
          <Tooltip key={item.provider.instanceId}>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="default"
                  className="w-full"
                  onClick={(event) =>
                    props.onSelectInstance(item.provider.instanceId, event.shiftKey)
                  }
                />
              }
            >
              <ProviderInstanceIcon
                driverKind={item.provider.driver}
                displayName={displayName}
                accentColor={item.provider.accentColor}
                acpRegistryIconUrl={item.provider.iconUrl}
                className="size-4"
                iconClassName="size-4"
              />
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-xs">{displayName}</span>
                <span className="block text-3xs font-normal text-muted-foreground">
                  {providerCapacityActivityLabel(item, messages)}
                </span>
              </span>
              <span className="shrink-0 text-xs tabular-nums">
                {item.remainingPercent === null
                  ? gt`Unknown`
                  : gt`${{ remaining: item.remainingPercent }}% left`}
              </span>
            </TooltipTrigger>
            <TooltipPopup side="left">
              {item.usageStatus}. {providerCapacityActivityLabel(item, messages)}.
              {item.provider.usageLimits
                ? gt` Last checked ${{ time: new Date(item.provider.usageLimits.checkedAt).toLocaleString() }}.`
                : ""}
            </TooltipPopup>
          </Tooltip>
        );
      })}
    </div>
  );
}
