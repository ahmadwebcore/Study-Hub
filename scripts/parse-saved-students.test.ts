import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSavedStudents } from "../src/services/parseSavedStudents.ts";
test("preserves original student identity and excludes credentials", () => {
  const raw = JSON.stringify([
    {
      id: "saved-1",
      name: "Saved student",
      email: "saved@example.invalid",
      password: "must-not-copy",
      access_token: "must-not-copy",
      assignedSubjectIds: ["sub_01", { secret: "must-not-copy" }],
    },
  ]);
  const result = parseSavedStudents(raw);
  assert.deepEqual(result, [
    {
      id: "saved-1",
      name: "Saved student",
      email: "saved@example.invalid",
      assignedSubjectIds: ["sub_01"],
    },
  ]);
  assert.equal(JSON.parse(raw)[0].password, "must-not-copy");
});
test("empty storage does not seed fictional students", () =>
  assert.deepEqual(parseSavedStudents("[]"), []));
test("malformed storage reports failure instead of pretending recovery", () =>
  assert.throws(
    () => parseSavedStudents('{"name":"wrong shape"}'),
    /not an array/,
  ));
