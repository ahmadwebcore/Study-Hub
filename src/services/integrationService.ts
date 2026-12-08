import { workspaceStore } from "./workspaceStore";
import { supabase } from "../lib/supabase";
export interface GoogleSheetsConfig {
  sheetUrl: string;
  webhookUrl: string;
  autoSyncEnabled: boolean;
  isConnected: boolean;
  lastSyncedAt?: string;
  syncFrequency: "instant" | "daily";
}

export interface GoogleSheetRow {
  id: string;
  date: string;
  studentName: string;
  activityType:
    | "Daily Attendance (Present)"
    | "30-Mark Test Evaluation"
    | "Daily Reading Quota"
    | "General Activity";
  subject: string;
  score: string; // e.g. "28/30 (93%)" or "Present (On-Time)"
  resultStatus: "PASSED" | "RETEST" | "PRESENT" | "COMPLETED" | "ABSENT";
  remarks: string;
  syncedAt: string;
  syncStatus: "synced" | "pending";
}

class IntegrationService {
  isValidSheetUrl(url?: string) {
    try {
      const u = new URL(url || "");
      return (
        u.protocol === "https:" &&
        u.hostname === "docs.google.com" &&
        u.pathname.startsWith("/spreadsheets/")
      );
    } catch {
      return false;
    }
  }
  getCreateSheetUrl() {
    return "https://sheets.new";
  }
  getGoogleSheetsConfig(): GoogleSheetsConfig {
    return (
      workspaceStore.list<GoogleSheetsConfig>("integration_config")[0] || {
        sheetUrl: "",
        webhookUrl: "",
        autoSyncEnabled: false,
        isConnected: false,
        syncFrequency: "instant",
      }
    );
  }
  async saveGoogleSheetsConfig(config: Partial<GoogleSheetsConfig>) {
    await workspaceStore.put("integration_config", {
      ...this.getGoogleSheetsConfig(),
      ...config,
      isConnected: false,
      id: "settings",
    });
  }
  getGoogleSheetSyncStream(): GoogleSheetRow[] {
    return workspaceStore.list<GoogleSheetRow>("activity");
  }
  async recordActivityInGoogleSheet(
    params: Omit<GoogleSheetRow, "id" | "syncedAt" | "syncStatus">,
  ) {
    await workspaceStore.put("activity", {
      ...params,
      id: crypto.randomUUID(),
      syncedAt: "",
      syncStatus: "pending",
    });
  }
  async sync() {
    const { data, error } = await supabase.functions.invoke(
      "study-hub-sheets",
      { body: { action: "sync" } },
    );
    if (error || !data?.success)
      throw new Error(
        data?.message ||
          error?.message ||
          "Google Sheets did not confirm this export.",
      );
    await workspaceStore.refresh();
    return data;
  }
  generateCSVForGoogleSheets(rows = this.getGoogleSheetSyncStream()) {
    const cell = (value: string) =>
      '"' +
      String(/^[=+@-]/.test(value) ? "'" + value : value).replace(/"/g, '""') +
      '"';
    return [
      "Date,Student,Activity,Subject,Score,Result,Remarks",
      ...rows.map((r) =>
        [
          r.date,
          r.studentName,
          r.activityType,
          r.subject,
          r.score,
          r.resultStatus,
          r.remarks,
        ]
          .map(cell)
          .join(","),
      ),
    ].join("\r\n");
  }
  downloadCSV(
    name = `StudyHub_Activity_${new Date().toISOString().slice(0, 10)}.csv`,
  ) {
    const url = URL.createObjectURL(
      new Blob([this.generateCSVForGoogleSheets()], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }
}
export const integrationService = new IntegrationService();
