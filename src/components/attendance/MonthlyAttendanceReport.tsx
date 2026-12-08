import { useEffect, useState } from "react";
import { attendanceService } from "../../services/attendanceService";
export function MonthlyAttendanceReport() {
  const [month, setMonth] = useState(() =>
      new Date().toISOString().slice(0, 7),
    ),
    [records, setRecords] = useState(() =>
      attendanceService.getMonthRecords(
        new Date().getFullYear(),
        new Date().getMonth(),
      ),
    );
  useEffect(() => {
    const load = () => {
      const [y, m] = month.split("-").map(Number);
      setRecords(attendanceService.getMonthRecords(y, m - 1));
    };
    load();
    window.addEventListener("studyhub_attendance_updated", load);
    return () =>
      window.removeEventListener("studyhub_attendance_updated", load);
  }, [month]);
  function download() {
    const cell = (s: string) =>
      '"' + (/^[=+@-]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"';
    const csv = [
      "Date,Student,Status,Checked in",
      ...records.map((r) =>
        [r.date, r.studentName, r.status, r.timeMarked || ""]
          .map(cell)
          .join(","),
      ),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "Attendance_" + month + ".csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="p-5 border rounded-2xl bg-white space-y-4">
      <div className="flex flex-wrap justify-between gap-3">
        <h2 className="font-bold text-xl">Attendance records</h2>
        <input
          type="month"
          aria-label="Attendance month"
          value={month}
          onChange={(e) => {
            if (e.target.value) setMonth(e.target.value);
          }}
        />
        <button
          disabled={!records.length}
          onClick={download}
          className="text-emerald-700"
        >
          Export month CSV
        </button>
      </div>
      <p className="text-sm text-zinc-500">
        {records.length} recorded check-ins. Missing days are not automatically
        marked absent.
      </p>
      {records.map((r) => (
        <div
          key={r.id}
          className="border-t pt-3 flex flex-wrap justify-between gap-2"
        >
          <span>
            {r.studentName} · {r.date}
          </span>
          <span>
            {r.status} ·{" "}
            {r.timeMarked ? new Date(r.timeMarked).toLocaleTimeString() : ""}
          </span>
        </div>
      ))}
    </section>
  );
}
