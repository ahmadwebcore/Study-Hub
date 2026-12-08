import { useEffect, useState } from "react";
import { targetPlannerService } from "../../services/targetPlannerService";
export function FebruarySprintTracker({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [stats, setStats] = useState(targetPlannerService.getPlannerStats()),
    [message, setMessage] = useState(""),
    [target, setTarget] = useState(""),
    [exam, setExam] = useState("");
  useEffect(() => {
    const refresh = () => {
      const s = targetPlannerService.getPlannerStats();
      setStats(s);
      setTarget(s.targetDate);
      setExam(s.boardExamDate);
    };
    refresh();
    window.addEventListener("studyhub_workspace_updated", refresh);
    return () =>
      window.removeEventListener("studyhub_workspace_updated", refresh);
  }, []);
  return (
    <section className="bg-white border rounded-2xl p-5 space-y-4">
      <h2 className="text-xl font-bold">Reading progress</h2>
      <p>
        {stats.totalCompletedPages} / {stats.totalBookPages} pages recorded ·{" "}
        {stats.overallCompletionPercentage}%
      </p>
      {message && <p role="status">{message}</p>}
      {!compact && (
        <form
          className="flex flex-wrap gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await targetPlannerService.setDates(target, exam);
              setMessage("Dates saved.");
            } catch (e) {
              setMessage(e instanceof Error ? e.message : "Save failed");
            }
          }}
        >
          <label>
            Reading deadline
            <input
              type="date"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="border p-2 block rounded"
            />
          </label>
          <label>
            Exam date
            <input
              type="date"
              value={exam}
              onChange={(e) => setExam(e.target.value)}
              className="border p-2 block rounded"
            />
          </label>
          <button className="border p-2 rounded">Save dates</button>
        </form>
      )}
      {stats.targetDate && (
        <p>
          {stats.daysToTarget} days until {stats.targetDate}
        </p>
      )}
      {!stats.subjectsQuota.length && (
        <p className="text-zinc-500">
          Set a reading target from a book in your Library. No progress has been
          recorded yet.
        </p>
      )}
      {stats.subjectsQuota.map((q) => (
        <div
          key={q.subjectId}
          className="border-t pt-3 flex justify-between gap-3"
        >
          <div>
            <strong>{q.bookTitle}</strong>
            <p>
              {q.completedPages} / {q.totalPages} pages
            </p>
          </div>
          <button
            className="text-emerald-700"
            disabled={q.completedPages >= q.totalPages}
            onClick={async () => {
              const value = Number(prompt("How many pages did you read?", "1"));
              if (!value) return;
              try {
                await targetPlannerService.recordStudySession(
                  q.subjectId,
                  value,
                );
                setMessage("Reading progress saved.");
              } catch (e) {
                setMessage(e instanceof Error ? e.message : "Save failed");
              }
            }}
          >
            Record pages
          </button>
        </div>
      ))}
    </section>
  );
}
