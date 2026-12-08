import { useEffect, useState } from "react";
import { mediaService, MediaItem } from "../../services/mediaService";
export function MediaCenterPage() {
  const [items, setItems] = useState<MediaItem[]>([]),
    [file, setFile] = useState<File | null>(null),
    [search, setSearch] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    const load = () => {
      void mediaService
        .fetchMediaItems("all", search)
        .then((x) => {
          if (active) setItems(x);
        })
        .catch((e) => {
          if (active) setMessage(e.message);
        });
    };
    load();
    window.addEventListener("studyhub_media_updated", load);
    return () => {
      active = false;
      window.removeEventListener("studyhub_media_updated", load);
    };
  }, [search]);
  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      await mediaService.addMediaItem(
        {
          category: file.type.startsWith("image/") ? "image" : "notes",
          fileType: file.type.startsWith("image/")
            ? "image"
            : file.name.endsWith(".pdf")
              ? "pdf"
              : "docx",
        },
        file,
      );
      setFile(null);
      setMessage("File uploaded to private storage.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <header>
        <h1 className="text-3xl font-bold">Media & resources</h1>
        <p className="text-zinc-500">
          Real files shared between you and your connected teacher or students.
        </p>
      </header>
      {message && (
        <p role="status" className="bg-amber-50 p-3 rounded-xl">
          {message}
        </p>
      )}
      <form
        onSubmit={upload}
        className="p-5 bg-white border rounded-2xl flex flex-wrap gap-4"
      >
        <input
          required
          aria-label="Choose file"
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        <button
          disabled={busy || !file}
          className="bg-emerald-700 text-white px-5 py-2 rounded-xl disabled:opacity-50"
        >
          {busy ? "Uploading…" : "Upload file"}
        </button>
        <p className="w-full text-sm text-zinc-500">
          Maximum 50 MB. Only linked accounts can read shared files.
        </p>
      </form>
      <input
        aria-label="Search files"
        placeholder="Search your resources"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="border p-3 rounded-xl w-full"
      />
      {!items.length && <p>No uploaded resources found.</p>}
      <div className="grid md:grid-cols-2 gap-4">
        {items.map((item) => (
          <article
            key={item.id}
            className="bg-white border rounded-2xl p-5 space-y-3"
          >
            <h2 className="font-bold break-all">{item.name}</h2>
            <p className="text-sm text-zinc-500">
              {item.uploadedBy} · {new Date(item.uploadedAt).toLocaleString()} ·{" "}
              {item.formattedSize}
            </p>
            <a
              className="text-emerald-700 font-semibold"
              href={item.fileUrl}
              target="_blank"
              rel="noreferrer"
            >
              Open / download
            </a>
            <button
              className="text-red-700 ml-4"
              disabled={busy}
              onClick={async () => {
                if (!confirm("Delete this file?")) return;
                setBusy(true);
                try {
                  await mediaService.deleteMediaItem(item.id);
                  setMessage("File deleted.");
                } catch (e) {
                  setMessage(e instanceof Error ? e.message : "Delete failed");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
