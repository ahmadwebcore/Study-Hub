import { useEffect, useState } from "react";
import {
  legacyRecovery,
  RecoveredStudent,
} from "../../services/legacyRecovery";
export function RecoveredStudentsPanel({ inactiveIds }: { inactiveIds: Set<string> }) {
  const [rows, setRows] = useState<RecoveredStudent[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [emails, setEmails] = useState<Record<string, string>>({}),
    [links, setLinks] = useState<Record<string, string>>({});
  useEffect(() => {
    let mounted = true;
    const load = () =>
      legacyRecovery
        .list()
        .then((r) => {
          if (mounted) setRows(r);
        })
        .catch((e) => {
          if (mounted) setMessage(e.message);
        });
    void legacyRecovery
      .recoverBrowserList()
      .then((n) => {
        if (mounted)
          setMessage(
            n
              ? `${n} browser-saved entries backed up. Original browser data is unchanged.`
              : "Saved students are listed below. They will appear as connected after completing invitation signup.",
          );
        return load();
      })
      .catch((e) => {
        if (mounted) setMessage(e.message);
        return load();
      });
    const timer = setInterval(load, 15000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);
  const visible = rows.filter(row => !row.student_id || !inactiveIds.has(row.student_id));
  return (
    <section className="bg-white text-slate-900 border border-emerald-200 rounded-2xl p-5 space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Saved student invitations</h2>
        <p className="text-sm text-zinc-500">
          {visible.length} saved students ·{" "}
          {visible.filter((r) => r.student_id).length} connected accounts
        </p>
      </div>
      {message && (
        <p role="status" className="text-sm bg-amber-50 text-amber-900 p-3 rounded-xl">
          {message}
        </p>
      )}
      {visible.map((r) => (
        <article key={r.id} className="border rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap justify-between gap-3 text-slate-900">
            <strong>{r.name}</strong>
            <span className="text-sm text-slate-600">
              {r.student_id
                ? "Connected account"
                : "Signup pending"}
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            {r.student_id
              ? "This student is connected to your teacher account."
              : r.email
                ? "Share a signup invitation for this saved email to connect the student."
                : "Enter the student's email to create a signup invitation."}
          </p>
          {!r.student_id && (
            <form
              className="flex flex-wrap gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const link = await legacyRecovery.invite(
                    r.id,
                    emails[r.id] ?? r.email ?? "",
                  );
                  setLinks({ ...links, [r.id]: link });
                  setMessage(
                    "Invitation saved. Share this link with the named student; signup will connect their account and recovered syllabus.",
                  );
                  setRows(await legacyRecovery.list());
                } catch (e) {
                  setMessage(
                    e instanceof Error
                      ? e.message
                      : "Could not create invitation",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <input
                required
                type="email"
                aria-label={`${r.name} actual email`}
                placeholder="Actual student email"
                value={emails[r.id] ?? r.email ?? ""}
                onChange={(e) =>
                  setEmails({ ...emails, [r.id]: e.target.value })
                }
                className="border border-slate-300 bg-white text-slate-900 placeholder:text-slate-500 rounded-lg p-2 flex-1 min-w-0"
              />
              <button
                disabled={busy}
                className="bg-emerald-700 text-white rounded-lg px-4 py-2"
              >
                Create signup invitation
              </button>
            </form>
          )}
          {links[r.id] && (
            <div className="space-y-2">
              <input
                readOnly
                aria-label={`${r.name} invitation link`}
                value={links[r.id]}
                className="border border-slate-300 bg-white text-slate-900 p-2 rounded-lg w-full"
              />
              <button
                className="text-emerald-700"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(links[r.id]);
                    setMessage("Invitation link copied.");
                  } catch {
                    setMessage(
                      "Select and copy the displayed invitation link.",
                    );
                  }
                }}
              >
                Copy invitation
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
