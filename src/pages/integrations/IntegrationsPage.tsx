import { useEffect, useState } from "react";
import { integrationService } from "../../services/integrationService";
export function IntegrationsPage() {
  const [config, setConfig] = useState(
      integrationService.getGoogleSheetsConfig(),
    ),
    [rows, setRows] = useState(integrationService.getGoogleSheetSyncStream()),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = () => {
      setConfig(integrationService.getGoogleSheetsConfig());
      setRows(integrationService.getGoogleSheetSyncStream());
    };
    load();
    window.addEventListener("studyhub_gsheet_updated", load);
    return () => window.removeEventListener("studyhub_gsheet_updated", load);
  }, []);
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
      setMessage("Operation completed.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Operation failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <h1 className="text-3xl font-bold">Activity export</h1>
      <p className="text-zinc-500">
        Export real recorded activity as CSV, or send it to your own Google Apps
        Script endpoint. Entering a spreadsheet URL alone does not connect
        Google Sheets.
      </p>
      {message && (
        <p role="status" className="bg-amber-50 p-3 rounded-xl">
          {message}
        </p>
      )}
      <form
        className="bg-white border rounded-2xl p-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => integrationService.saveGoogleSheetsConfig(config));
        }}
      >
        <label className="block">
          Spreadsheet URL (optional)
          <input
            type="url"
            className="block border p-3 rounded-xl w-full"
            value={config.sheetUrl}
            onChange={(e) => setConfig({ ...config, sheetUrl: e.target.value })}
          />
        </label>
        <label className="block">
          Google Apps Script web app URL
          <input
            type="url"
            placeholder="https://script.google.com/macros/s/.../exec"
            className="block border p-3 rounded-xl w-full"
            value={config.webhookUrl}
            onChange={(e) =>
              setConfig({ ...config, webhookUrl: e.target.value })
            }
          />
        </label>
        <p className="text-sm text-zinc-500">
          Your endpoint must accept JSON rows with stable IDs, ignore duplicate
          IDs, and return JSON with success: true after saving. This page does
          not enable automatic background exports.
        </p>
        <button disabled={busy} className="border p-3 rounded-xl">
          Save settings
        </button>
        <button
          type="button"
          disabled={busy || !config.webhookUrl}
          className="ml-3 bg-emerald-700 text-white p-3 rounded-xl disabled:opacity-50"
          onClick={() => void run(() => integrationService.sync())}
        >
          Export pending rows
        </button>
      </form>
      <div className="flex justify-between">
        <h2 className="font-bold">{rows.length} recorded activities</h2>
        <button
          disabled={!rows.length}
          onClick={() => integrationService.downloadCSV()}
          className="text-emerald-700"
        >
          Download CSV
        </button>
      </div>
      {!rows.length && (
        <p>
          No activity recorded yet. New submissions, approvals and attendance
          will appear here.
        </p>
      )}
      {rows.map((r) => (
        <article key={r.id} className="border p-4 rounded-xl">
          <strong>
            {r.studentName} · {r.activityType}
          </strong>
          <p>{r.remarks}</p>
          <p className="text-sm text-zinc-500">
            {r.date} ·{" "}
            {r.syncStatus === "synced" ? "Export confirmed" : "Not exported"}
          </p>
        </article>
      ))}
    </div>
  );
}
