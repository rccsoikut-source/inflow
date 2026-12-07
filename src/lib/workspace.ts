import "server-only";
import { eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { workspaceSettings } from "@/db/schema";
import { DEFAULT_WORKSPACE_CONFIG, type WorkspaceConfig } from "./workspace-types";

export const getWorkspaceConfig = cache(async (): Promise<WorkspaceConfig> => {
  try {
    const [row] = await db
      .select()
      .from(workspaceSettings)
      .where(eq(workspaceSettings.key, "config"))
      .limit(1);
    if (!row?.value) return DEFAULT_WORKSPACE_CONFIG;
    const savedName =
      row.value.workspaceName?.trim() ||
      (row.value.brandName && row.value.brandName !== "Inflow" ? row.value.brandName.trim() : "") ||
      DEFAULT_WORKSPACE_CONFIG.workspaceName;
    return {
      ...DEFAULT_WORKSPACE_CONFIG,
      ...row.value,
      workspaceName: savedName,
      brandName: savedName,
      logoUrl: row.value.logoUrl?.trim() || null,
      needs: Array.isArray(row.value.needs) && row.value.needs.length ? row.value.needs : DEFAULT_WORKSPACE_CONFIG.needs,
      callStatuses:
        Array.isArray(row.value.callStatuses) && row.value.callStatuses.length
          ? row.value.callStatuses
          : DEFAULT_WORKSPACE_CONFIG.callStatuses,
      leadSources:
        Array.isArray(row.value.leadSources) && row.value.leadSources.length
          ? row.value.leadSources
          : DEFAULT_WORKSPACE_CONFIG.leadSources,
    };
  } catch {
    return DEFAULT_WORKSPACE_CONFIG;
  }
});
