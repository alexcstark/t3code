import { T, useMessages } from "gt-react-native";
import { useAtomValue } from "@effect/atom-react";
import {
  providerCapacityActivityLabel,
  rankProviderCapacity,
  scheduleProviderCapacityExpiry,
  type ProviderCapacity,
} from "@t3tools/client-runtime/state/provider-capacity";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useEffect, useReducer } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import type { ProviderGroup } from "../../lib/modelOptions";
import { providerCapacityEnvironmentsAtom } from "../../state/providerCapacity";
import { ListChoiceRow as ChoiceRow } from "../../components/ui/ListChoiceRow";

const NO_CAPACITY: readonly ProviderCapacity[] = [];

/** Ranks the environment's ready providers that still offer a selectable model. */
export function useProviderCapacity(input: {
  readonly environmentId: EnvironmentId | null;
  readonly currentThreadId?: ThreadId | null;
  readonly providerGroups: readonly ProviderGroup[];
}): readonly ProviderCapacity[] {
  const messages = useMessages();
  const [capacityNow, refreshCapacityNow] = useReducer(
    (_previous: number) => Date.now(),
    undefined,
    Date.now,
  );
  const environments = useAtomValue(providerCapacityEnvironmentsAtom);
  const selectableIds = new Set(
    input.providerGroups
      .filter((group) => group.models.some((model) => !model.isUnavailable && !model.isHidden))
      .map((group) => group.providerKey),
  );
  const capacity =
    input.environmentId === null
      ? NO_CAPACITY
      : rankProviderCapacity({
          environmentId: input.environmentId,
          currentThreadId: input.currentThreadId ?? null,
          providers:
            environments
              .find((environment) => environment.environmentId === input.environmentId)
              ?.providers.filter(
                (provider) =>
                  provider.enabled &&
                  provider.status === "ready" &&
                  selectableIds.has(provider.instanceId),
              ) ?? [],
          environments,
          now: capacityNow,
          resolve: messages,
        });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- schedules the next provider quota expiry and cancels its timer on unmount
  useEffect(() => scheduleProviderCapacityExpiry(capacity, refreshCapacityNow), [capacity]);
  return capacity;
}

/** The thread settings opening view; selecting a provider narrows the catalog to its models. */
export function ProviderCapacitySection(props: {
  readonly capacity: readonly ProviderCapacity[];
  readonly providerGroups: readonly ProviderGroup[];
  readonly onSelectProvider: (providerKey: string) => void;
}) {
  const messages = useMessages();
  return (
    <View className="mx-4 mb-2">
      <Text className="px-1 pb-1 pt-2 text-sm font-t3-medium text-foreground-muted">
        <T>Provider capacity</T>
      </Text>
      <Text className="mb-2 px-1 text-xs text-foreground-muted">
        <T>Most remaining first · activity across your T3 environments</T>
      </Text>
      <View className="overflow-hidden rounded-2xl bg-grouped-card">
        {props.capacity.map((item, index) => (
          <ChoiceRow
            key={item.provider.instanceId}
            label={
              props.providerGroups.find((group) => group.providerKey === item.provider.instanceId)
                ?.providerLabel ?? String(item.provider.instanceId)
            }
            description={`${item.usageStatus} · ${providerCapacityActivityLabel(item, messages)}`}
            selected={false}
            separated={index > 0}
            onPress={() => props.onSelectProvider(item.provider.instanceId)}
          />
        ))}
      </View>
    </View>
  );
}
