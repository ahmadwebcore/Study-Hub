import { workspaceStore } from "./workspaceStore";
export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  formattedDate: string; // e.g. "Monday, Nov 16, 2026"
  studentId: string;
  studentName: string;
  status: "present" | "absent" | "sunday_off" | "holiday";
  timeMarked?: string; // e.g. "09:15 AM"
  subjectOfDay: string; // e.g. "Physical Education"
  testStatus?: "submitted" | "pending" | "graded";
  testScore?: number;
  testMaxScore?: number;
  testResult?: "passed" | "retest";
  syncedToGoogleSheet: boolean;
  syncedAt?: string;
  isAfterDeadline?: boolean;
}

export interface MonthlyAttendanceStats {
  monthName: string;
  year: number;
  totalDays: number;
  workingDays: number;
  presentDays: number;
  absentDays: number;
  sundaysOff: number;
  attendancePercentage: number;
  onTimeSubmissionPercentage: number;
  daysOnSchedule: number;
  daysLateOrAfter: number;
}

class AttendanceService {
  getTodayString() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Karachi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
  getTodayRecord() {
    return workspaceStore
      .list<AttendanceRecord>("attendance")
      .find(
        (r) =>
          r.date === this.getTodayString() &&
          r.studentId === workspaceStore.user?.id,
      );
  }
  isTodayMarked() {
    return this.getTodayRecord()?.status === "present";
  }
  async markPresentToday(_studentName?: string) {
    if (!workspaceStore.user || workspaceStore.user.role !== "student")
      throw new Error("Sign in with a student account to check in.");
    const date = this.getTodayString();
    const record = await workspaceStore.put(
      "attendance",
      {
        id: date,
        date,
        formattedDate: new Date().toLocaleDateString('en-PK', {timeZone:'Asia/Karachi'}),
        timeMarked: new Date().toLocaleTimeString('en-PK', {timeZone:'Asia/Karachi', hour:'numeric', minute:'2-digit'}),
        studentId: workspaceStore.user.id,
        studentName: workspaceStore.user.name,
        status: "present" as const,
        subjectOfDay: "Daily check-in",
        syncedToGoogleSheet: false,
      },
      workspaceStore.user.id,
    );
    return { success: true, record: record as AttendanceRecord };
  }
  getMonthRecords(year: number, monthIndex: number) {
    const prefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    return workspaceStore
      .list<AttendanceRecord>("attendance")
      .filter((r) => r.date.startsWith(prefix))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  getMonthlyStats(year: number, monthIndex: number): MonthlyAttendanceStats {
    const records = this.getMonthRecords(year, monthIndex);
    const present = records.filter((r) => r.status === "present").length;
    const absent = records.filter((r) => r.status === "absent").length;
    const total = present + absent;
    return {
      monthName: new Date(year, monthIndex, 1).toLocaleString(undefined, {
        month: "long",
      }),
      year,
      totalDays: records.length,
      workingDays: total,
      presentDays: present,
      absentDays: absent,
      sundaysOff: records.filter((r) => r.status === "sunday_off").length,
      attendancePercentage: total ? Math.round((present / total) * 100) : 0,
      onTimeSubmissionPercentage: 0,
      daysOnSchedule: 0,
      daysLateOrAfter: 0,
    };
  }
}
export const attendanceService = new AttendanceService();
