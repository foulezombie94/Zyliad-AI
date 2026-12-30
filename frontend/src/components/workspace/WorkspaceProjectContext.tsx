"use client";

import { createContext, useContext } from "react";

export const WorkspaceProjectContext = createContext<string | null>(null);

export function useWorkspaceProjectId() {
  return useContext(WorkspaceProjectContext);
}
