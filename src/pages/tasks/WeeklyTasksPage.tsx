import { useEffect, useState } from "react";
import { taskService, DailyTask } from "../../services/taskService";
import { subjectService } from "../../services/subjectService";
import { studentService } from "../../services/studentService";
import { useRole } from "../../hooks/useRole";
export function WeeklyTasksPage() {
  const { role, user } = useRole();
  const [tasks, setTasks] = useState<DailyTask[]>([]),
    [subjects, setSubjects] = useState<any[]>([]),
    [students, setStudents] = useState<any[]>([]);
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [subject, setSubject] = useState(""),
    [student, setStudent] = useState(""),
    [due, setDue] = useState(new Date().toISOString().slice(0, 10)),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    const load = () => setTasks(taskService.getTasks());
    load();
    window.addEventListener("studyhub_tasks_updated", load);
    void subjectService.fetchSubjects().then(setSubjects);
    if (role === "teacher" && user?.id)
      void studentService.fetchStudents(user.id).then(setStudents);
    return () => window.removeEventListener("studyhub_tasks_updated", load);
  }, [user?.id, role]);
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
      setMessage("Saved to your account.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <header>
        <h1 className="text-3xl font-bold">Study tasks</h1>
        <p className="text-zinc-500">
          Assignments, submissions and teacher feedback update across connected
          accounts.
        </p>
      </header>
      {message && (
        <p role="status" className="p-3 bg-amber-50 rounded-xl">
          {message}
        </p>
      )}
      <form
        className="p-5 bg-white border rounded-2xl grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await taskService.createCustomTask({
              title,
              description,
              subjectId: subject,
              subjectName: subjects.find((s) => s.id === subject)?.name || "",
              dueDate: due,
              studentId: student || undefined,
            });
            setTitle("");
            setDescription("");
          });
        }}
      >
        <h2 className="font-bold">
          {role === "teacher" ? "Assign work" : "Plan study work"}
        </h2>
        <input
          required
          placeholder="Task title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="border p-2 rounded"
        />
        <textarea
          required
          placeholder="Instructions"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="border p-2 rounded"
        />
        <select
          required
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className="border p-2 rounded"
        >
          <option value="">Choose subject</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {role === "teacher" && (
          <select
            value={student}
            onChange={(e) => setStudent(e.target.value)}
            className="border p-2 rounded"
          >
            <option value="">All linked students</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name || s.full_name || s.email}
              </option>
            ))}
          </select>
        )}
        <input
          required
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          className="border p-2 rounded"
        />
        <button
          disabled={busy}
          className="bg-emerald-700 text-white rounded-xl p-3 disabled:opacity-50"
        >
          Save task
        </button>
      </form>
      {!tasks.length && (
        <p className="p-8 border rounded-2xl text-zinc-500">
          No tasks saved yet.
        </p>
      )}
      {tasks.map((t) => (
        <article
          key={t.id}
          className="p-5 border rounded-2xl bg-white space-y-3"
        >
          <div className="flex justify-between gap-4">
            <h2 className="font-bold">{t.title}</h2>
            <span>{t.status.replaceAll("_", " ")}</span>
          </div>
          <p>{t.description}</p>
          <p className="text-sm text-zinc-500">
            {t.subjectName} · {t.studentName} · Due {t.dueDate}
          </p>
          {t.studentSubmission && (
            <p className="bg-zinc-50 p-3 rounded-xl">
              Submission: {t.studentSubmission.notes}
            </p>
          )}
          {t.approval && (
            <p className="bg-emerald-50 p-3 rounded-xl">
              Teacher feedback: {t.approval.feedback}
            </p>
          )}
          {((role === "student" &&
            ["pending", "overdue", "revision_requested"].includes(t.status)) ||
            (role === "teacher" && t.status === "submitted_for_approval")) && (
            <>
              <textarea
                aria-label={role === "teacher" ? "Feedback" : "Submission"}
                placeholder={
                  role === "teacher"
                    ? "Feedback"
                    : "Describe your completed work. Upload supporting files in Media."
                }
                value={notes[t.id] || ""}
                onChange={(e) => setNotes({ ...notes, [t.id]: e.target.value })}
                className="border p-3 rounded-xl w-full"
              />
              <button
                disabled={busy || !notes[t.id]?.trim()}
                className="bg-emerald-700 text-white p-2 rounded-lg"
                onClick={() =>
                  void run(() =>
                    role === "teacher"
                      ? taskService.approveTask(
                          t.id,
                          user?.name || "Teacher",
                          notes[t.id],
                        )
                      : taskService.submitTaskForApproval(t.id, notes[t.id]),
                  )
                }
              >
                {role === "teacher" ? "Approve work" : "Submit to teacher"}
              </button>
              {role === "teacher" && (
                <button
                  disabled={busy || !notes[t.id]?.trim()}
                  className="ml-3 border p-2 rounded-lg"
                  onClick={() =>
                    void run(() =>
                      taskService.requestRevision(
                        t.id,
                        user?.name || "Teacher",
                        notes[t.id],
                      ),
                    )
                  }
                >
                  Request revision
                </button>
              )}
            </>
          )}
          {role === "teacher" && (
            <button
              disabled={busy}
              className="text-red-700 ml-3"
              onClick={() => {
                if (confirm("Delete this task?"))
                  void run(() => taskService.deleteTask(t.id));
              }}
            >
              Delete task
            </button>
          )}
        </article>
      ))}
    </div>
  );
}
