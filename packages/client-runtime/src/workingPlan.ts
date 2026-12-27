import {
  OrchestrationV2DispatchCommandError,
  type WorkingPlan,
  type WorkingPlanContent,
  type WorkingPlanStep,
} from "@t3tools/contracts/orchestrationV2";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Atom from "effect/reactivity/Atom";

type SaveOutcome = "saved" | "conflict" | "failed";

const isDispatchCommandError = Schema.is(OrchestrationV2DispatchCommandError);

export function workingPlanSaveFailure(error: unknown): "conflict" | "failed" {
  return isDispatchCommandError(error) && error.code === "working_plan_conflict"
    ? "conflict"
    : "failed";
}
type SavePlan = (content: WorkingPlanContent, expectedRevision: number) => Promise<SaveOutcome>;

export const emptyWorkingPlan: WorkingPlanContent = {
  goal: "",
  summary: "",
  notes: "",
  steps: [],
};

interface PlanEditorSnapshot {
  readonly content: WorkingPlanContent;
  readonly saved: WorkingPlan | null;
  readonly status: "saved" | "editing" | "saving" | "conflict" | "failed";
}

class WorkingPlanEditor {
  private readonly listeners = new Set<() => void>();
  private saved: WorkingPlan | null = null;
  private changes: Partial<WorkingPlanContent> | null = null;
  private baseRevision = 0;
  private debounce: AbortController | undefined;
  private saving: Promise<void> | null = null;
  private save: SavePlan | null = null;
  private snapshot: PlanEditorSnapshot = {
    content: emptyWorkingPlan,
    saved: null,
    status: "saved",
  };

  readonly getSnapshot = () => this.snapshot;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(status: PlanEditorSnapshot["status"]) {
    this.snapshot = {
      content: { ...(this.saved?.content ?? emptyWorkingPlan), ...this.changes },
      saved: this.saved,
      status,
    };
    for (const listener of this.listeners) listener();
  }

  syncSaved(plan: WorkingPlan | null) {
    if (!plan || plan.revision <= (this.saved?.revision ?? 0)) return;
    this.saved = plan;
    if (this.changes && !this.saving && plan.revision > this.baseRevision) {
      this.debounce?.abort();
      this.publish("conflict");
      return;
    }
    this.publish(this.snapshot.status);
  }

  edit(changes: Partial<WorkingPlanContent>, save: SavePlan) {
    if (this.changes === null) this.baseRevision = this.saved?.revision ?? 0;
    this.changes = { ...this.changes, ...changes };
    this.save = save;
    if (this.snapshot.status === "conflict") {
      this.publish("conflict");
      return;
    }
    this.publish(this.saving ? "saving" : "editing");
    this.debounce?.abort();
    const debounce = new AbortController();
    this.debounce = debounce;
    void Effect.runPromise(Effect.sleep(500), { signal: debounce.signal }).then(
      () => void this.flush(),
      () => undefined,
    );
  }

  discard() {
    if (this.saving) return;
    this.debounce?.abort();
    this.changes = null;
    this.publish("saved");
  }

  retry() {
    this.baseRevision = this.saved?.revision ?? 0;
    this.publish("editing");
    return this.flush();
  }

  async flush(): Promise<number | null> {
    this.debounce?.abort();
    while (this.saving || this.changes) {
      if (this.saving) {
        await this.saving;
        continue;
      }
      if (!this.save || this.snapshot.status === "conflict" || this.snapshot.status === "failed") {
        return null;
      }
      const content = this.snapshot.content;
      const revision = this.baseRevision + 1;
      const submitted = this.changes;
      this.publish("saving");
      this.saving = this.save(content, this.baseRevision)
        .catch((): SaveOutcome => "failed")
        .then((outcome) => {
          this.saving = null;
          if (outcome !== "saved") {
            this.publish(outcome);
            return;
          }
          if (!this.saved || this.saved.revision < revision) this.saved = { revision, content };
          this.baseRevision = revision;
          const remaining = { ...this.changes };
          if (remaining.goal === submitted?.goal) delete remaining.goal;
          if (remaining.summary === submitted?.summary) delete remaining.summary;
          if (remaining.notes === submitted?.notes) delete remaining.notes;
          if (remaining.steps === submitted?.steps) delete remaining.steps;
          this.changes = Object.keys(remaining).length === 0 ? null : remaining;
          this.publish(
            this.changes ? (this.saved.revision > revision ? "conflict" : "editing") : "saved",
          );
        });
      await this.saving;
    }
    return this.saved?.revision ?? null;
  }
}

export const workingPlanEditorAtom = Atom.family((_threadKey: string) =>
  Atom.make(() => new WorkingPlanEditor()).pipe(Atom.setIdleTTL("30 minutes")),
);

export function moveWorkingPlanStep(
  steps: WorkingPlanContent["steps"],
  index: number,
  target: number,
): WorkingPlanContent["steps"] {
  if (target < 0 || target >= steps.length || target === index) return steps;
  const step = steps[index];
  if (!step) return steps;
  const result = steps.filter((_, position) => position !== index);
  result.splice(target, 0, step);
  return result;
}

export function updateWorkingPlanStep(
  steps: WorkingPlanContent["steps"],
  step: WorkingPlanStep,
): WorkingPlanContent["steps"] {
  return steps.map((item) => {
    if (item.id === step.id) return step;
    return step.status === "in_progress" && item.status === "in_progress"
      ? { ...item, status: "pending" }
      : item;
  });
}
