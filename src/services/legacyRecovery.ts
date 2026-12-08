import { supabase } from "../lib/supabase";
import { parseSavedStudents } from "./parseSavedStudents";
export type RecoveredStudent = {
  id: string;
  name: string;
  email: string | null;
  source: string;
  student_id: string | null;
  recovered_at: string;
};
export const legacyRecovery = {
  async recoverBrowserList() {
    const raw = localStorage.getItem("studyhub_registered_students_list");
    if (!raw) return 0;
    const entries = parseSavedStudents(raw);
    if (!entries.length) return 0;
    const { data, error } = await supabase.rpc("recover_student_entries", {
      p_entries: entries,
      p_source: "browser_saved_list",
    });
    if (error) throw new Error(error.message);
    return Number(data) || 0;
  },
  async list(): Promise<RecoveredStudent[]> {
    const { data, error } = await supabase
      .from("recovered_students")
      .select("id,name,email,source,student_id,recovered_at")
      .order("recovered_at");
    if (error) throw new Error(error.message);
    return data || [];
  },
  async invite(id: string, email: string) {
    const { data, error } = await supabase.rpc("invite_recovered_student", {
      p_record: id,
      p_email: email,
    });
    if (error) throw new Error(error.message);
    return `${window.location.origin}/accept-invite?token=${encodeURIComponent(data.token)}`;
  },
};
