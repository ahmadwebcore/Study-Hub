import { workspaceStore } from "./workspaceStore";
import { studentService } from "./studentService";
export interface DailyTask {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  sourceType: "syllabus" | "book_pdf" | "manual" | "document" | "screenshot";
  sourceTitle: string;
  title: string;
  description: string;
  assignedDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  dayOfWeek:
    | "Monday"
    | "Tuesday"
    | "Wednesday"
    | "Thursday"
    | "Friday"
    | "Saturday"
    | "Sunday";
  isSundayOff: boolean;
  isPakistanHoliday?: boolean;
  holidayName?: string;
  urduName?: string;
  priority?: "low" | "normal" | "high";
  pagesRange?: string;
  estimatedMinutes: number;
  status:
    | "pending"
    | "submitted_for_approval"
    | "approved"
    | "revision_requested"
    | "overdue";
  studentSubmission?: {
    submittedAt: string;
    notes: string;
    attachmentUrl?: string;
    attachmentName?: string;
  };
  approval?: {
    approvedBy: string;
    approvedAt: string;
    feedback?: string;
  };
  overdueAlertSent?: boolean;
  studentId: string;
  studentName: string;
}

class TaskService {
  getTasks(filters?: {
    subjectId?: string;
    status?: DailyTask["status"] | "all";
    studentId?: string;
  }) {
    return workspaceStore
      .list<DailyTask>("task")
      .filter(
        (t) =>
          (!filters?.subjectId ||
            filters.subjectId === "all" ||
            t.subjectId === filters.subjectId) &&
          (!filters?.status ||
            filters.status === "all" ||
            t.status === filters.status) &&
          (!filters?.studentId || t.studentId === filters.studentId),
      );
  }
  getApprovedCompletedTasks(studentId?: string) {
    return this.getTasks({ studentId, status: "approved" });
  }
  async createCustomTask(p: {
    title: string;
    description: string;
    subjectId: string;
    subjectName: string;
    dueDate: string;
    estimatedMinutes?: number;
    studentId?: string;
    studentName?: string;
  }) {
    if (
      !p.title.trim() ||
      !p.subjectId ||
      !/^\d{4}-\d{2}-\d{2}$/.test(p.dueDate)
    )
      throw new Error("Choose a title, subject and due date.");
    const user = workspaceStore.user;
    if (!user) throw new Error("Sign in first.");
    const students =
      user.role === "student"
        ? [{ id: user.id, name: user.name }]
        : p.studentId
          ? [{ id: p.studentId, name: p.studentName || "" }]
          : await studentService.fetchStudents(user.id);
    if (!students.length)
      throw new Error("Invite a student before assigning work.");
    let saved: DailyTask | undefined;
    for (const student of students) {
      const record: DailyTask = {
        id: crypto.randomUUID(),
        title: p.title,
        description: p.description,
        subjectId: p.subjectId,
        subjectName: p.subjectName,
        subjectCode: "",
        sourceType: "manual",
        sourceTitle: "Study task",
        assignedDate: new Date().toISOString().slice(0, 10),
        dueDate: p.dueDate,
        dayOfWeek: new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(
          new Date(p.dueDate + "T12:00:00"),
        ) as DailyTask["dayOfWeek"],
        isSundayOff: false,
        estimatedMinutes: p.estimatedMinutes || 45,
        status: "pending",
        studentId: student.id,
        studentName: student.name,
      };
      saved = await workspaceStore.put("task", record, student.id);
    }
    return saved!;
  }
  async submitTaskForApproval(
    id: string,
    notes: string,
    attachmentName?: string,
  ) {
    const t = this.getTasks().find((t) => t.id === id);
    if (!t) throw new Error("Task not found.");
    if (!notes.trim()) throw new Error("Describe your submitted work.");
    return workspaceStore.put(
      "task",
      {
        ...t,
        status: "submitted_for_approval" as const,
        studentSubmission: {
          submittedAt: new Date().toISOString(),
          notes,
          attachmentName,
        },
      },
      t.studentId,
    );
  }
  async approveTask(id: string, name: string, feedback?: string) {
    return this.review(id, name, feedback || "", "approved");
  }
  async requestRevision(id: string, name: string, feedback: string) {
    return this.review(id, name, feedback, "revision_requested");
  }
  private async review(
    id: string,
    name: string,
    feedback: string,
    status: DailyTask["status"],
  ) {
    const t = this.getTasks().find((t) => t.id === id);
    if (!t) throw new Error("Task not found.");
    return workspaceStore.put(
      "task",
      {
        ...t,
        status,
        approval: {
          approvedBy: name,
          approvedAt: new Date().toISOString(),
          feedback,
        },
      },
      t.studentId,
    );
  }
  async deleteTask(id: string) {
    await workspaceStore.remove("task", id);
    return true;
  }
}
export const taskService = new TaskService();
