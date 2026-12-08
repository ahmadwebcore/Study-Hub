import { supabase } from "../lib/supabase";
type Row = {
  id: string;
  kind: string;
  owner_id: string;
  student_id: string | null;
  data: Record<string, any>;
  created_at: string;
};
class WorkspaceStore {
  private rows: Row[] = [];
  private refreshVersion = 0;
  user: { id: string; name: string; role: "teacher" | "student" } | null = null;
  private emit() {
    for (const event of [
      "studyhub_workspace_updated",
      "studyhub_tasks_updated",
      "studyhub_attendance_updated",
      "studyhub_media_updated",
      "studyhub_gsheet_updated",
      "studyhub_notification_preferences_updated",
      "storage",
    ])
      window.dispatchEvent(new Event(event));
  }
  connect(user: NonNullable<WorkspaceStore["user"]>) {
    this.user = user;
    this.rows = [];
    this.emit();
    const refresh = () => {
      void this.refresh().catch((error) => this.report(error));
    };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    const channel = supabase
      .channel(`workspace-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "workspace_records" },
        refresh,
      )
      .subscribe();
    return () => {
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
      this.user = null;
      this.rows = [];
      this.emit();
    };
  }
  report(error: unknown) {
    window.dispatchEvent(
      new CustomEvent("studyhub_sync_error", {
        detail:
          error instanceof Error ? error.message : "Database update failed.",
      }),
    );
  }
  async refresh() {
    const version = ++this.refreshVersion;
    const account = this.user?.id;
    if (!account) return;
    const { data, error } = await supabase
      .from("workspace_records")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    if (account !== this.user?.id || version !== this.refreshVersion) return;
    this.rows = data || [];
    this.emit();
  }
  list<T>(kind: string): T[] {
    return this.rows
      .filter(
        (row) =>
          row.kind === kind &&
          (kind !== "target" || row.owner_id === this.user?.id),
      )
      .map((row) => ({ ...row.data, id: row.id })) as T[];
  }
  async put<T extends { id: string }>(
    kind: string,
    record: T,
    studentId?: string,
  ): Promise<T> {
    if (!this.user) throw new Error("Sign in before saving.");
    const { data, error } = await supabase.rpc("save_workspace_record", {
      p_id: record.id,
      p_kind: kind,
      p_data: record,
      p_student: studentId || null,
    });
    if (error) {
      const failure = new Error(error.message);
      this.report(failure);
      throw failure;
    }
    await this.refresh();
    return { ...data.data, id: data.id } as T;
  }
  async remove(kind: string, id: string) {
    const { error } = await supabase.rpc("delete_workspace_record", {
      p_kind: kind,
      p_id: id,
    });
    if (error) {
      const failure = new Error(error.message);
      this.report(failure);
      throw failure;
    }
    await this.refresh();
  }
}
export const workspaceStore = new WorkspaceStore();
