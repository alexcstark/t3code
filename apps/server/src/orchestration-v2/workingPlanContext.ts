import type { WorkingPlan, WorkingPlanStep } from "@t3tools/contracts/orchestrationV2";

const MAX_PLAN_CONTEXT_CHARS = 8_000;
const MAX_CHANGE_SUMMARY_CHARS = 1_000;

function limitText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const suffix = "\n[More in t3_working_plan]";
  return maxLength < suffix.length ? "" : text.slice(0, maxLength - suffix.length) + suffix;
}

const stepLabel: Record<WorkingPlanStep["status"], string> = {
  pending: "Pending",
  in_progress: "In progress",
  completed: "Done",
};

export function formatWorkingPlan(plan: WorkingPlan, budget = MAX_PLAN_CONTEXT_CHARS): string {
  const { goal, summary, notes, steps } = plan.content;
  return limitText(
    [
      `Working Plan (revision ${plan.revision})`,
      "Follow the current goal and steps. Use t3_working_plan to record progress and keep human edits.",
      ...(goal === "" ? [] : [`Goal: ${goal}`]),
      ...(summary === "" ? [] : [`Where we left off: ${summary}`]),
      ...steps.map((step, index) => `${index + 1}. [${stepLabel[step.status]}] ${step.text}`),
      ...(notes === "" ? [] : [`Notes: ${notes}`]),
    ].join("\n"),
    Math.min(MAX_PLAN_CONTEXT_CHARS, budget),
  );
}

export function formatWorkingPlanUpdate(
  plan: WorkingPlan,
  previous: WorkingPlan | undefined,
): string {
  if (previous === undefined) {
    return `The user shared a Working Plan for the current run.\n\n${formatWorkingPlan(plan)}`;
  }

  const { content } = plan;
  const before = previous.content;
  const oldSteps = new Map(before.steps.map((step) => [step.id, step]));
  const currentSteps = new Map(content.steps.map((step) => [step.id, step]));
  const changes = [
    ...(content.goal === before.goal ? [] : ["Goal updated."]),
    ...(content.summary === before.summary ? [] : ["Resume summary updated."]),
    ...(content.notes === before.notes ? [] : ["Notes updated."]),
    ...(before.steps
      .filter((step) => currentSteps.has(step.id))
      .map((step) => step.id)
      .join(",") ===
    content.steps
      .filter((step) => oldSteps.has(step.id))
      .map((step) => step.id)
      .join(",")
      ? []
      : ["Steps reordered."]),
  ];
  for (const step of content.steps) {
    const old = oldSteps.get(step.id);
    if (old === undefined) changes.push(`Added: ${step.text}`);
    else if (old.text !== step.text || old.status !== step.status) {
      changes.push(`Updated: [${stepLabel[step.status]}] ${step.text}`);
    }
  }
  for (const step of before.steps) {
    if (!currentSteps.has(step.id)) changes.push(`Removed: ${step.text}`);
  }
  const changeSummary =
    changes.length === 0
      ? "The saved content is unchanged."
      : limitText(changes.map((change) => `- ${change}`).join("\n"), MAX_CHANGE_SUMMARY_CHARS);
  return `The user updated the Working Plan for the current run. Changes since revision ${previous.revision}:\n${changeSummary}\n\n${formatWorkingPlan(plan)}`;
}
