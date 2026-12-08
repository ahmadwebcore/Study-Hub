// Generates an additive SQL recovery script; does not connect or write to the database.
import { stripTypeScriptTypes } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const teacher = process.argv[process.argv.indexOf("--teacher") + 1];
const output = process.argv[process.argv.indexOf("--out") + 1];
if (
  !process.argv.includes("--teacher") ||
  !/^[a-f0-9-]{36}$/i.test(teacher) ||
  !process.argv.includes("--out")
)
  throw new Error(
    "Usage: node scripts/build-legacy-syllabus-recovery.mjs --teacher UUID --out scratch/recover.sql",
  );
const source = readFileSync("src/data/sampleData.ts", "utf8");
const code = stripTypeScriptTypes(
  source.replace(/^import[\s\S]*?from '..\/types';/, ""),
);
const legacy = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
const payload = {
  source: "src/data/sampleData.ts",
  source_sha256: createHash("sha256").update(source).digest("hex"),
  subjects: legacy.SAMPLE_SUBJECTS.map((s) => ({
    legacyId: s.id,
    name: s.name,
    code: s.code,
    accentColor: s.accentColor,
    category: s.category,
    scheduleDays: s.scheduleDays,
    units: legacy.SAMPLE_SYLLABUS.filter((u) => u.subjectId === s.id).map(
      (u) => ({
        legacyId: u.id,
        number: u.unitNumber,
        title: u.title,
        description: u.description,
        topics: u.topics.map((t) => ({
          legacyId: t.id,
          title: t.title,
          hours: t.estimatedHours,
          notes: t.notesContent || null,
        })),
      }),
    ),
  })),
};
const json = JSON.stringify(payload).replaceAll("'", "''");
writeFileSync(
  output,
  `begin;
select set_config('request.jwt.claims',json_build_object('sub','${teacher}','role','authenticated')::text,true);
set local role authenticated;
select public.restore_legacy_syllabus('${json}'::jsonb);
reset role;
commit;
`,
);
console.log(
  "Recovery SQL generated. Existing rows and student progress are preserved.",
);
