// Recover only known student-record fields. Never read auth sessions, passwords or MFA keys.
const fields = [
  "id",
  "name",
  "email",
  "grade",
  "academicClass",
  "course",
  "board",
  "academicSession",
  "rollNumber",
  "enrolledAt",
  "assignedSubjectIds",
  "enrolledSubjects",
  "overallPerformance",
  "attendanceRate",
  "pendingAssignmentsCount",
  "upcomingTestsCount",
  "lastActive",
  "status",
];
export function parseSavedStudents(raw: string): Record<string, unknown>[] {
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed))
    throw new Error(
      "Saved student list is not an array. Original browser data was preserved.",
    );
  return parsed
    .filter(
      (x) =>
        x &&
        typeof x === "object" &&
        typeof x.name === "string" &&
        x.name.trim().length >= 2,
    )
    .map((x) =>
      Object.fromEntries(
        fields
          .filter(
            (k) =>
              typeof x[k] === "string" ||
              typeof x[k] === "number" ||
              Array.isArray(x[k]),
          )
          .map((k) => [
            k,
            Array.isArray(x[k])
              ? x[k].filter((v: unknown) => typeof v === "string")
              : x[k],
          ]),
      ),
    );
}
