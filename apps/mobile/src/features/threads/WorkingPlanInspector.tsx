import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import {
  emptyWorkingPlan,
  moveWorkingPlanStep,
  updateWorkingPlanStep,
  workingPlanEditorAtom,
  workingPlanSaveFailure,
} from "@t3tools/client-runtime/working-plan";
import { CommandId, type RunId } from "@t3tools/contracts/baseSchemas";
import { WORKING_PLAN_LIMITS, type WorkingPlan, type WorkingPlanContent, type WorkingPlanDelivery, type WorkingPlanStep } from "@t3tools/contracts/orchestrationV2";
import { type ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react-native";
import { createContext, use, useEffect, useState, useSyncExternalStore } from "react";
import { TextInput, View } from "react-native";
import { AppBar } from "../../components/ui/AppBar";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { ScreenScrollView } from "../../components/ui/ScreenScrollView";
import { cn } from "../../lib/cn";
import { uuidv4 } from "../../lib/uuid";
import { orchestrationEnvironment } from "../../state/orchestration";
import { useAtomCommand } from "../../state/use-atom-command";
import { InspectorSheetContext } from "../layout/workspace-inspector-sheet";

export interface WorkingPlanImportAction {
  readonly hasPlan: boolean;
  readonly open: (markdown: string) => void;
}

export const WorkingPlanImportContext = createContext<WorkingPlanImportAction | null>(null);

const PLAN_INPUT = "rounded-lg border border-border px-3 py-2 text-base text-foreground";

export function WorkingPlanInspector(props: {
  readonly threadRef: ScopedThreadRef;
  readonly plan: WorkingPlan | null;
  readonly delivery: WorkingPlanDelivery | null;
  readonly targetRunId: RunId | null;
  readonly canEdit: boolean;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const sheetClose = use(InspectorSheetContext);
  const editor = useAtomValue(workingPlanEditorAtom(scopedThreadKey(props.threadRef)));
  const state = useSyncExternalStore(editor.subscribe, editor.getSnapshot);
  const dispatch = useAtomCommand(orchestrationEnvironment.v2.workingPlanCommand, {
    reportFailure: false,
  });
  const permitted = useAtomValue(
    orchestrationEnvironment.v2.workingPlanCommand.permissionAtom(props.threadRef.environmentId),
  );
  const [newStep, setNewStep] = useState("");
  const [sending, setSending] = useState(false);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- merges live revisions from the server into the shared local draft
  useEffect(() => editor.syncSaved(props.plan), [editor, props.plan]);

  const { threadRef, targetRunId, delivery } = props;
  const canEdit = props.canEdit && permitted;
  const edit = (change: Partial<WorkingPlanContent>) => {
    if (!canEdit) return;
    editor.edit(change, async (content, expectedRevision) => {
      const result = await dispatch({
        environmentId: threadRef.environmentId,
        input: {
          type: "working-plan.save",
          commandId: CommandId.make(uuidv4()),
          threadId: threadRef.threadId,
          expectedRevision,
          content,
        },
      });
      return result._tag === "Success"
        ? "saved"
        : workingPlanSaveFailure(squashAtomCommandFailure(result));
    });
  };
  const { content, saved, status } = state;
  const updateStep = (step: WorkingPlanStep) =>
    edit({ steps: updateWorkingPlanStep(content.steps, step) });
  const addStep = () => {
    const text = newStep.trim();
    if (!text || content.steps.length >= WORKING_PLAN_LIMITS.steps) return;
    edit({ steps: [...content.steps, { id: uuidv4(), text, status: "pending" }] });
    setNewStep("");
  };
  const isRunDeliveryPending =
    delivery?.status === "sending" && delivery.targetRunId === targetRunId;
  const send = async () => {
    if (!canEdit || sending || isRunDeliveryPending || targetRunId === null) return;
    setSending(true);
    setDeliveryFailed(false);
    const revision = await editor.flush();
    if (revision !== null) {
      const result = await dispatch({
        environmentId: threadRef.environmentId,
        input: {
          type: "working-plan.deliver",
          commandId: CommandId.make(uuidv4()),
          threadId: threadRef.threadId,
          revision,
          targetRunId,
        },
      });
      setDeliveryFailed(result._tag !== "Success");
    }
    setSending(false);
  };
  const nextStep = content.steps.find((step) => step.status === "pending");
  const activeDelivery =
    saved && delivery?.revision === saved.revision && delivery.targetRunId === targetRunId
      ? delivery.status
      : null;
  const deliveryPending = sending || isRunDeliveryPending;
  const currentRevisionSent = activeDelivery === "sent" && status === "saved";
  const fields = [
    { key: "goal", label: gt`Goal`, maxLength: WORKING_PLAN_LIMITS.goal },
    { key: "summary", label: gt`Where we left off`, maxLength: WORKING_PLAN_LIMITS.summary },
  ] as const;

  return (
    <View className="flex-1 bg-screen">
      <AppBar title={gt`Working Plan`} onClose={sheetClose ?? props.onClose} />
      <ScreenScrollView keyboardShouldPersistTaps="handled">
        {saved === null && status === "saved" ? (
          <View className="gap-3 p-4">
            <Text className="text-foreground-muted">
              {gt`Keep a goal, steps, and notes with this thread.`}
            </Text>
            {canEdit && (
              <Button label={gt`Create working plan`} onPress={() => edit(emptyWorkingPlan)} />
            )}
          </View>
        ) : (
          <View className="gap-4 p-4">
            {fields.map((field) => (
              <View key={field.key} className="gap-1.5">
                <Text className="font-t3-medium text-foreground">{field.label}</Text>
                <TextInput
                  multiline
                  accessibilityLabel={field.label}
                  editable={canEdit}
                  className={PLAN_INPUT}
                  value={content[field.key]}
                  maxLength={field.maxLength}
                  onChangeText={(value) => edit({ [field.key]: value })}
                />
              </View>
            ))}
            <View className="gap-1 border-y border-border py-3">
              <Text className="font-t3-medium text-foreground">{gt`Next step`}</Text>
              <Text className="text-foreground-muted">
                {nextStep?.text ?? gt`No upcoming step`}
              </Text>
            </View>
            <View className="gap-2">
              <Text className="font-t3-medium text-foreground">{gt`Steps`}</Text>
              {content.steps.map((step, index) => (
                <View
                  key={step.id}
                  className={cn(
                    "gap-1 rounded-lg p-2",
                    step.status === "in_progress" && "bg-primary/10",
                  )}
                >
                  <TextInput
                    accessibilityLabel={gt`Step`}
                    editable={canEdit}
                    className={PLAN_INPUT}
                    value={step.text}
                    maxLength={WORKING_PLAN_LIMITS.stepText}
                    onChangeText={(text) => updateStep({ ...step, text })}
                  />
                  {step.status === "in_progress" && (
                    <Text className="text-primary-text">{gt`In progress`}</Text>
                  )}
                  {step.status === "completed" && (
                    <Text className="text-foreground-muted">{gt`Completed`}</Text>
                  )}
                  {canEdit && (
                    <View className="flex-row flex-wrap items-center gap-1">
                      <Button
                        size="compact"
                        label={
                          step.status === "completed" ? gt`Reopen step` : gt`Complete step`
                        }
                        onPress={() =>
                          updateStep({
                            ...step,
                            status: step.status === "completed" ? "pending" : "completed",
                          })
                        }
                      />
                      {step.status === "pending" && (
                        <Button
                          size="compact"
                          label={gt`Start step`}
                          onPress={() => updateStep({ ...step, status: "in_progress" })}
                        />
                      )}
                      <IconButton
                        icon="arrow.up"
                        accessibilityLabel={gt`Move step up`}
                        disabled={index === 0}
                        onPress={() =>
                          edit({ steps: moveWorkingPlanStep(content.steps, index, index - 1) })
                        }
                      />
                      <IconButton
                        icon="arrow.down"
                        accessibilityLabel={gt`Move step down`}
                        disabled={index === content.steps.length - 1}
                        onPress={() =>
                          edit({ steps: moveWorkingPlanStep(content.steps, index, index + 1) })
                        }
                      />
                      <IconButton
                        icon="xmark"
                        accessibilityLabel={gt`Remove step`}
                        onPress={() =>
                          edit({ steps: content.steps.filter((item) => item.id !== step.id) })
                        }
                      />
                    </View>
                  )}
                </View>
              ))}
              {canEdit && content.steps.length < WORKING_PLAN_LIMITS.steps && (
                <View className="gap-2">
                  <TextInput
                    accessibilityLabel={gt`New step`}
                    placeholder={gt`New step`}
                    className={PLAN_INPUT}
                    maxLength={WORKING_PLAN_LIMITS.stepText}
                    value={newStep}
                    onChangeText={setNewStep}
                    onSubmitEditing={addStep}
                  />
                  <Button
                    size="compact"
                    label={gt`Add step`}
                    disabled={!newStep.trim()}
                    onPress={addStep}
                  />
                </View>
              )}
            </View>
            <View className="gap-1.5">
              <Text className="font-t3-medium text-foreground">{gt`Notes`}</Text>
              <TextInput
                multiline
                accessibilityLabel={gt`Notes`}
                editable={canEdit}
                className={PLAN_INPUT}
                value={content.notes}
                maxLength={WORKING_PLAN_LIMITS.notes}
                onChangeText={(notes) => edit({ notes })}
              />
            </View>
            {status === "conflict" && saved && (
              <View className="gap-1 border-t border-border pt-3">
                <Text className="font-t3-medium text-foreground">{gt`Saved version`}</Text>
                <Text className="text-foreground-muted">{saved.content.goal}</Text>
                <Text className="text-foreground-muted">{saved.content.summary}</Text>
                {saved.content.steps.map((step) => (
                  <Text key={step.id} className="text-foreground-muted">
                    {step.text}
                  </Text>
                ))}
                <Text className="text-foreground-muted">{saved.content.notes}</Text>
              </View>
            )}
          </View>
        )}
      </ScreenScrollView>
      {(saved !== null || status !== "saved") && (
        <View className="gap-2 border-t border-border p-4">
          <Text accessibilityLiveRegion="polite" className="text-sm text-foreground-muted">
            {status === "conflict"
              ? gt`The saved plan changed while you were editing.`
              : status === "failed"
                ? gt`Could not save plan`
                : status === "saved"
                  ? gt`Saved to this thread`
                  : gt`Saving…`}
          </Text>
          {status === "conflict" && canEdit ? (
            <View className="flex-row flex-wrap gap-2">
              <Button
                size="compact"
                label={gt`Use saved version`}
                onPress={() => editor.discard()}
              />
              <Button
                size="compact"
                label={gt`Keep my edits`}
                onPress={() => void editor.retry()}
              />
            </View>
          ) : status === "failed" && canEdit ? (
            <Button size="compact" label={gt`Retry`} onPress={() => void editor.retry()} />
          ) : (
            canEdit &&
            targetRunId !== null && (
              <Button
                tone="primary"
                size="compact"
                disabled={currentRevisionSent}
                loading={deliveryPending}
                label={
                  deliveryPending
                    ? gt`Sending…`
                    : currentRevisionSent
                      ? gt`Sent to agent`
                      : gt`Send plan update now`
                }
                onPress={() => void send()}
              />
            )
          )}
          {saved && !currentRevisionSent && !deliveryPending && (
            <Text className="text-sm text-foreground-muted">
              {deliveryFailed || delivery?.status === "next_turn"
                ? gt`Will be included on the next turn`
                : gt`Uses latest plan on next turn`}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
