import { workspaceStore } from "./workspaceStore";
export interface SubjectTargetQuota {
  subjectId: string;
  subjectName: string;
  urduName: string;
  code: string;
  assignedDay:
    "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday";
  accentColor: string;
  bookTitle: string;
  totalPages: number;
  completedPages: number;
  totalChapters: number;
  completedChapters: number;
  dailyPageTarget: number;
  dailyTopicsTarget: string;
  teacherGuideNote: string;
  keyExamTips: string[];
}

export interface TargetPlannerStats {
  targetDate: string; // '2027-02-28'
  boardExamDate: string; // '2027-05-15'
  daysToTarget: number;
  activeStudyDaysToTarget: number; // excluding Sundays
  daysToExams: number;
  overallCompletionPercentage: number;
  totalBookPages: number;
  totalCompletedPages: number;
  subjectsQuota: SubjectTargetQuota[];
}

class TargetPlannerService {
  async registerBook(params: {
    subjectId: string;
    subjectName: string;
    code: string;
    bookTitle: string;
    totalPages?: number;
  }) {
    if (!params.totalPages || params.totalPages < 1)
      throw new Error(
        "Enter the real book page count before setting a reading target.",
      );
    const previous = this.getSubjectQuota(params.subjectId);
    await workspaceStore.put("target", {
      id: params.subjectId,
      subjectId: params.subjectId,
      subjectName: params.subjectName,
      urduName: params.subjectName,
      code: params.code,
      bookTitle: params.bookTitle,
      totalPages: params.totalPages,
      completedPages: previous?.completedPages || 0,
      totalChapters: 0,
      completedChapters: 0,
      assignedDay: "Monday",
      accentColor: "#10b981",
      dailyPageTarget: 0,
      dailyTopicsTarget: "Personal reading target",
      teacherGuideNote: "Record the pages you have read.",
      keyExamTips: [],
    });
  }
  async setDates(targetDate: string, boardExamDate: string) {
    await workspaceStore.put("target", {
      id: "dates",
      targetDate,
      boardExamDate,
    });
  }
  getPlannerStats(): TargetPlannerStats {
    const dates = workspaceStore
      .list<{ id: string; targetDate?: string; boardExamDate?: string }>(
        "target",
      )
      .find((x) => x.targetDate !== undefined);
    const quotas = workspaceStore
      .list<SubjectTargetQuota>("target")
      .filter((x) => x.subjectId);
    const days = (date?: string) =>
      date
        ? Math.max(
            0,
            Math.ceil((new Date(date).getTime() - Date.now()) / 86400000),
          )
        : 0;
    const totalBookPages = quotas.reduce((n, q) => n + q.totalPages, 0),
      totalCompletedPages = quotas.reduce((n, q) => n + q.completedPages, 0);
    return {
      targetDate: dates?.targetDate || "",
      boardExamDate: dates?.boardExamDate || "",
      daysToTarget: days(dates?.targetDate),
      daysToExams: days(dates?.boardExamDate),
      activeStudyDaysToTarget: Math.floor((days(dates?.targetDate) * 6) / 7),
      totalBookPages,
      totalCompletedPages,
      overallCompletionPercentage: totalBookPages
        ? Math.round((totalCompletedPages / totalBookPages) * 100)
        : 0,
      subjectsQuota: quotas,
    };
  }
  getSubjectQuota(subjectId: string) {
    return this.getPlannerStats().subjectsQuota.find(
      (q) => q.subjectId === subjectId,
    );
  }
  async updateSubjectProgress(subjectId: string, pages: number) {
    const q = this.getSubjectQuota(subjectId);
    if (!q) throw new Error("Add a reading target first.");
    if (!Number.isFinite(pages) || pages <= 0)
      throw new Error("Enter a positive page count.");
    await workspaceStore.put("target", {
      ...q,
      id: subjectId,
      completedPages: Math.min(q.totalPages, q.completedPages + pages),
    });
    return this.getPlannerStats();
  }
  async recordStudySession(subjectId: string, pages = 1) {
    return this.updateSubjectProgress(subjectId, pages);
  }
  getTodayTarget() {
    const dayOfWeek = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
    }).format(new Date());
    return {
      dayOfWeek,
      isSundayOff: dayOfWeek === "Sunday",
      quota: this.getPlannerStats().subjectsQuota.find(
        (q) => q.assignedDay === dayOfWeek,
      ),
    };
  }
}
export const targetPlannerService = new TargetPlannerService();
