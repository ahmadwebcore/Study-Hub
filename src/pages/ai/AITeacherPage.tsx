import { useEffect, useRef, useState } from "react";
import { Bot, Send, Trash2 } from "lucide-react";
import {
  aiStudyBotService,
  AIChatMessage,
} from "../../services/aiStudyBotService";
export function AITeacherPage() {
  const [messages, setMessages] = useState<AIChatMessage[]>([]),
    [query, setQuery] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const load = () => {
      if (!busy) setMessages(aiStudyBotService.getChatHistory());
    };
    load();
    window.addEventListener("studyhub_workspace_updated", load);
    return () => window.removeEventListener("studyhub_workspace_updated", load);
  }, [busy]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim() || busy) return;
    const text = query.trim();
    const next = [
      ...messages,
      {
        id: crypto.randomUUID(),
        sender: "user" as const,
        text,
        timestamp: new Date().toISOString(),
      },
    ];
    setBusy(true);
    setError("");
    setMessages(next);
    setQuery("");
    try {
      await aiStudyBotService.saveChatHistory(next);
      const response = await aiStudyBotService.askAI(text, next);
      await aiStudyBotService.saveChatHistory([...next, response]);
      setMessages([...next, response]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to send message.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="max-w-4xl mx-auto bg-white border rounded-3xl overflow-hidden shadow-sm">
      <header className="p-6 border-b flex justify-between gap-4 bg-emerald-50">
        <div>
          <h1 className="font-bold text-2xl flex items-center gap-3">
            <Bot /> Study assistant
          </h1>
          <p className="text-sm text-zinc-600 mt-2">
            Private conversation with context from your connected dashboard.
          </p>
        </div>
        <button
          aria-label="Clear conversation"
          disabled={busy}
          onClick={async () => {
            if (!confirm("Delete your saved conversation?")) return;
            setBusy(true);
            try {
              await aiStudyBotService.clearChatHistory();
              setMessages([]);
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not clear chat");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Trash2 size={18} />
        </button>
      </header>
      <div
        className="h-[55vh] overflow-y-auto p-5 space-y-5"
        aria-live="polite"
      >
        {!messages.length && (
          <div className="p-8 text-center text-zinc-500">
            <Bot className="mx-auto mb-4" />
            <p>
              Ask about saved tasks, test submissions, marks or a study topic.
            </p>
            <p className="text-sm mt-2">
              If the cloud provider is unavailable, replies clearly identify
              limited dashboard mode.
            </p>
          </div>
        )}
        {messages.map((m) => (
          <article
            key={m.id}
            className={
              "p-4 rounded-2xl max-w-[90%] " +
              (m.sender === "user"
                ? "ml-auto bg-emerald-700 text-white"
                : "bg-zinc-50 border")
            }
          >
            <div className="whitespace-pre-wrap break-words leading-relaxed">
              {m.text}
            </div>
            <p className="text-xs opacity-60 mt-3">
              {m.sourceLabel ? m.sourceLabel + " · " : ""}
              {new Date(m.timestamp).toLocaleString()}
            </p>
          </article>
        ))}
        {busy && <p className="text-zinc-500">Checking your saved data…</p>}
        <div ref={end} />
      </div>
      {error && (
        <p role="alert" className="mx-5 p-3 bg-red-50 text-red-700 rounded-xl">
          {error}
        </p>
      )}
      <form onSubmit={send} className="p-5 flex gap-3 border-t">
        <textarea
          aria-label="Message"
          maxLength={4000}
          rows={2}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask your study assistant…"
          className="border rounded-xl p-3 flex-1 resize-none"
        />
        <button
          aria-label="Send message"
          disabled={busy || !query.trim()}
          className="px-5 bg-emerald-700 text-white rounded-xl disabled:opacity-50"
        >
          <Send size={20} />
        </button>
      </form>
    </section>
  );
}
