import { createContext } from "react";

export interface WorkingPlanImportAction {
  readonly hasPlan: boolean;
  readonly open: (markdown: string) => void;
}

export const WorkingPlanImportContext = createContext<WorkingPlanImportAction | null>(null);
