import { useAtomValue } from "@effect/atom-react";
import { CommandId, type RunId } from "@t3tools/contracts/baseSchemas";
import {
  WORKING_PLAN_LIMITS,
  type WorkingPlan,
  type WorkingPlanContent,
  type WorkingPlanDelivery,
  type WorkingPlanStep,
} from "@t3tools/contracts/orchestrationV2";
import { type ScopedThreadRef } from "@t3tools/contracts/environment";
import type { OrchestrationV2Command } from "@t3tools/contracts/orchestrationV2";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import {
  emptyWorkingPlan,
  moveWorkingPlanStep,
  updateWorkingPlanStep,
  workingPlanSaveFailure,
  workingPlanEditorAtom,
} from "@t3tools/client-runtime/working-plan";
import { T, useGT } from "gt-react";
import { ArrowDown, ArrowUp, Play, Plus, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { randomUUID } from "~/lib/utils";
import { orchestrationEnvironment } from "~/state/orchestration";
import { useAtomCommand } from "~/state/use-atom-command";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";

export interface WorkingPlanPanelProps {
  readonly threadRef: ScopedThreadRef;
  readonly plan: WorkingPlan | null;
  readonly delivery: WorkingPlanDelivery | null;
  readonly targetRunId: RunId | null;
  readonly canEdit: boolean;
  readonly ready: boolean;
  readonly draftThread?:
    | Omit<
        Extract<OrchestrationV2Command, { type: "thread.create" }>,
        "commandId" | "type" | "createdBy" | "creationSource"
      >
    | undefined;
}

export function WorkingPlanPanel({
  threadRef,
  plan,
  delivery,
  targetRunId,
  canEdit: allowEdit,
  ready,
  draftThread,
}: WorkingPlanPanelProps) {
  const gt = useGT();
  const editor = useAtomValue(workingPlanEditorAtom(scopedThreadKey(threadRef)));
  const state = useSyncExternalStore(editor.subscribe, editor.getSnapshot);
  const dispatch = useAtomCommand(orchestrationEnvironment.v2.workingPlanCommand, {
    reportFailure: false,
  });
  const createThread = useAtomCommand(orchestrationEnvironment.v2.dispatchCommand, {
    reportFailure: false,
  });
  const permitted = useAtomValue(
    orchestrationEnvironment.v2.workingPlanCommand.permissionAtom(threadRef.environmentId),
  );
  const canEdit = allowEdit && permitted;
  const [newStep, setNewStep] = useState("");
  const [sending, setSending] = useState(false);
  const [deliveryFailed, setDeliveryFailed] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- merges the server revision from the thread stream into the shared local draft
  useEffect(() => editor.syncSaved(plan), [editor, plan]);

  const target = { environmentId: threadRef.environmentId, threadId: threadRef.threadId };
  const edit = (change: Partial<WorkingPlanContent>) => {
    if (!canEdit) return;
    editor.edit(change, async (content, expectedRevision) => {
      if (expectedRevision === 0 && draftThread) {
        // The composer may have created the same thread before the draft's save ran.
        await createThread({
          environmentId: target.environmentId,
          input: {
            ...draftThread,
            type: "thread.create",
            createdBy: "user",
            creationSource: "web",
            commandId: CommandId.make(`working-plan-thread:${target.threadId}`),
          },
        });
      }
      const result = await dispatch({
        environmentId: target.environmentId,
        input: {
          type: "working-plan.save",
          commandId: CommandId.make(randomUUID()),
          threadId: target.threadId,
          expectedRevision,
          content,
        },
      });
      if (result._tag === "Success") return "saved";
      return workingPlanSaveFailure(squashAtomCommandFailure(result));
    });
  };
  const { content, saved, status } = state;
  const updateStep = (step: WorkingPlanStep) =>
    edit({ steps: updateWorkingPlanStep(content.steps, step) });
  const addStep = () => {
    const text = newStep.trim();
    if (!text || content.steps.length >= WORKING_PLAN_LIMITS.steps) return;
    edit({ steps: [...content.steps, { id: randomUUID(), text, status: "pending" }] });
    setNewStep("");
  };
  const isRunDeliveryPending =
    delivery?.status === "sending" && delivery.targetRunId === targetRunId;
  const send = async () => {
    if (!canEdit || sending || isRunDeliveryPending || targetRunId === null) return;
    setDeliveryFailed(false);
    setSending(true);
    const revision = await editor.flush();
    if (revision !== null) {
      const result = await dispatch({
        environmentId: target.environmentId,
        input: {
          type: "working-plan.deliver",
          commandId: CommandId.make(randomUUID()),
          threadId: target.threadId,
          revision,
          targetRunId,
        },
      });
      setDeliveryFailed(result._tag !== "Success");
    }
    setSending(false);
  };

  if (!ready && saved === null) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        <T>Loading working plan…</T>
      </div>
    );
  }

  if (saved === null && status === "saved") {
    return (
      <div className="flex flex-col items-start gap-3 p-4">
        <p className="text-sm text-muted-foreground">
          <T>Keep a goal, steps, and notes with this thread.</T>
        </p>
        {canEdit && (
          <Button size="sm" onClick={() => edit(emptyWorkingPlan)}>
            <Plus />
            <T>Create working plan</T>
          </Button>
        )}
      </div>
    );
  }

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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {fields.map((field) => (
          <label className="block space-y-1.5" key={field.key}>
            <span className="block text-sm font-medium">{field.label}</span>
            <Textarea
              rows={1}
              size="sm"
              value={content[field.key]}
              maxLength={field.maxLength}
              readOnly={!canEdit}
              onChange={(event) => edit({ [field.key]: event.target.value })}
            />
          </label>
        ))}
        <section className="space-y-1 border-y py-3">
          <h3 className="text-sm font-medium">
            <T>Next step</T>
          </h3>
          <p className="text-sm text-muted-foreground">{nextStep?.text ?? gt`No upcoming step`}</p>
        </section>
        <section className="space-y-2">
          <h3 className="text-sm font-medium">
            <T>Steps</T>
          </h3>
          <ol className="space-y-1">
            {content.steps.map((step, index) => (
              <li
                key={step.id}
                data-current={step.status === "in_progress" ? "" : undefined}
                className="flex flex-wrap items-center gap-1 rounded-md px-1 py-0.5 data-current:bg-primary/10"
              >
                <Checkbox
                  aria-label={gt`Complete step`}
                  checked={step.status === "completed"}
                  disabled={!canEdit}
                  onCheckedChange={(checked) =>
                    updateStep({ ...step, status: checked ? "completed" : "pending" })
                  }
                />
                <div className="min-w-20 flex-1">
                  <Input
                    aria-label={gt`Step`}
                    size="sm"
                    maxLength={WORKING_PLAN_LIMITS.stepText}
                    value={step.text}
                    readOnly={!canEdit}
                    onChange={(event) => updateStep({ ...step, text: event.target.value })}
                  />
                </div>
                {step.status === "in_progress" && (
                  <span className="px-1 text-xs text-primary">
                    <T>In progress</T>
                  </span>
                )}
                {canEdit && (
                  <div className="flex items-center">
                    {step.status === "pending" && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={gt`Start step`}
                        onClick={() => updateStep({ ...step, status: "in_progress" })}
                      >
                        <Play />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={gt`Move step up`}
                      disabled={index === 0}
                      onClick={() =>
                        edit({ steps: moveWorkingPlanStep(content.steps, index, index - 1) })
                      }
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={gt`Move step down`}
                      disabled={index === content.steps.length - 1}
                      onClick={() =>
                        edit({ steps: moveWorkingPlanStep(content.steps, index, index + 1) })
                      }
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={gt`Remove step`}
                      onClick={() =>
                        edit({ steps: content.steps.filter((item) => item.id !== step.id) })
                      }
                    >
                      <X />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          {canEdit && content.steps.length < WORKING_PLAN_LIMITS.steps && (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                addStep();
              }}
            >
              <div className="min-w-0 flex-1">
                <Input
                  placeholder={gt`New step`}
                  aria-label={gt`New step`}
                  size="sm"
                  maxLength={WORKING_PLAN_LIMITS.stepText}
                  value={newStep}
                  onChange={(event) => setNewStep(event.target.value)}
                />
              </div>
              <Button size="sm" variant="outline" type="submit" disabled={!newStep.trim()}>
                <Plus />
                <T>Add step</T>
              </Button>
            </form>
          )}
        </section>
        <label className="block space-y-1.5 border-t pt-3">
          <span className="block text-sm font-medium">
            <T>Notes</T>
          </span>
          <Textarea
            rows={2}
            size="sm"
            value={content.notes}
            maxLength={WORKING_PLAN_LIMITS.notes}
            readOnly={!canEdit}
            onChange={(event) => edit({ notes: event.target.value })}
          />
        </label>
        {status === "conflict" && saved && (
          <details className="space-y-2 rounded-md border p-2 text-xs">
            <summary className="cursor-pointer">
              <T>Review saved version</T>
            </summary>
            <p className="whitespace-pre-wrap break-words">{saved.content.goal}</p>
            <p className="whitespace-pre-wrap break-words">{saved.content.summary}</p>
            <ol className="list-decimal pl-5">
              {saved.content.steps.map((step) => (
                <li key={step.id}>{step.text}</li>
              ))}
            </ol>
            <p className="whitespace-pre-wrap break-words">{saved.content.notes}</p>
          </details>
        )}
      </div>
      <footer className="space-y-2 border-t px-4 py-3 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span role="status">
            {status === "conflict"
              ? gt`The saved plan changed while you were editing.`
              : status === "failed"
                ? gt`Could not save plan`
                : status === "saved"
                  ? gt`Saved to this thread`
                  : gt`Saving…`}
          </span>
          {status === "conflict" && canEdit ? (
            <div className="flex gap-1">
              <Button variant="ghost" size="xs" onClick={() => editor.discard()}>
                <T>Use saved version</T>
              </Button>
              <Button variant="outline" size="xs" onClick={() => void editor.retry()}>
                <T>Keep my edits</T>
              </Button>
            </div>
          ) : status === "failed" && canEdit ? (
            <Button variant="outline" size="xs" onClick={() => void editor.retry()}>
              <T>Retry</T>
            </Button>
          ) : (
            canEdit &&
            targetRunId !== null && (
              <Button
                size="sm"
                disabled={deliveryPending || currentRevisionSent}
                onClick={() => void send()}
              >
                {deliveryPending
                  ? gt`Sending…`
                  : currentRevisionSent
                    ? gt`Sent to agent`
                    : gt`Send plan update now`}
              </Button>
            )
          )}
        </div>
        {saved && !currentRevisionSent && !deliveryPending && (
          <p>
            {deliveryFailed || delivery?.status === "next_turn"
              ? gt`Will be included on the next turn`
              : gt`Uses latest plan on next turn`}
          </p>
        )}
      </footer>
    </div>
  );
}
