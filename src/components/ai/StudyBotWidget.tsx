import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Sparkles,
  Bot,
  Copy,
  CheckCheck,
  Zap,
  Settings,
  Brain,
  Maximize2,
  Minimize2,
  AlertCircle,
  Check,
  MessageSquare,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  aiStudyBotService,
  AIChatMessage,
  AIChatAction,
  AIProviderConfig,
} from '../../services/aiStudyBotService';

export const StudyBotWidget: React.FC = () => {
  const { role, user } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [inputQuery, setInputQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [memoryNotes, setMemoryNotes] = useState('');
  const [memorySaving, setMemorySaving] = useState(false);
  const [chatError, setChatError] = useState('');
  const sendingRef = useRef(false);
  const accountRef = useRef(user?.id);
  useEffect(() => { accountRef.current = user?.id; }, [user?.id]);
  const dialogRef = useRef<HTMLElement>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline Key & Model Configuration Drawer state
  const [showConfigDrawer, setShowConfigDrawer] = useState(false);
  const [aiConfig, setAiConfig] = useState<AIProviderConfig>(() =>
    aiStudyBotService.loadConfig()
  );
  const [testFeedback, setTestFeedback] = useState<{
    status: 'idle' | 'testing' | 'success' | 'error';
    message: string;
    latencyMs?: number;
  }>({ status: 'idle', message: '' });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isTeacher = role === 'teacher';

  const loadAllChatData = React.useCallback(() => {
    setMessages(aiStudyBotService.getChatHistory(role as 'teacher' | 'student'));
    const freshConfig = aiStudyBotService.loadConfig();
    setAiConfig(freshConfig);
  }, [role]);

  useEffect(() => {
    if (!isLoading) loadAllChatData();
    const refresh=()=>{if(!isLoading)loadAllChatData();};
    window.addEventListener('studyhub_workspace_updated',refresh);
    return()=>window.removeEventListener('studyhub_workspace_updated',refresh);
  }, [loadAllChatData, user?.id, isLoading]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        if (!sendingRef.current) inputRef.current?.focus();
      }, 50);
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  const handleTestAndSaveConfig = async () => {
    setTestFeedback({ status: 'testing', message: 'Checking the protected AI connection…' });
    const res = await aiStudyBotService.testConnection(aiConfig);
    if (res.success) {
      setTestFeedback({
        status: 'success',
        message: `${res.message} (${res.latencyMs}ms)`,
        latencyMs: res.latencyMs,
      });
      setTimeout(() => {
        setShowConfigDrawer(false);
        setTestFeedback({ status: 'idle', message: '' });
      }, 2000);
    } else {
      setTestFeedback({
        status: 'error',
        message: res.message,
      });
    }
  };

  const handleSaveMemory = async () => {
    setMemorySaving(true);
    setChatError('');
    try { await aiStudyBotService.saveMemoryNotes(memoryNotes); setShowMemory(false); }
    catch (error) { setChatError(error instanceof Error ? error.message : 'Could not save memory.'); }
    finally { setMemorySaving(false); }
  };

  useEffect(() => {
    setInputQuery(''); setChatError(''); setShowMemory(false);
  }, [user?.id]);

  useEffect(() => {
    const close = () => setIsOpen(false);
    window.addEventListener('studyhub_open_notifications', close);
    return () => window.removeEventListener('studyhub_open_notifications', close);
  }, []);

  const handleOpenFeature = (path: string) => {
    setIsOpen(false);
    navigate(path);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputQuery).trim();
    if (!text || sendingRef.current || text.length > 4000) return;
    const account = user?.id;
    sendingRef.current = true;
    setChatError('');

    // AI Academic Copilot Mode
    const userMsg: AIChatMessage = {
      id: `msg_u_${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toISOString(),
    };

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setInputQuery('');
    setIsLoading(true);

    try {
      await aiStudyBotService.saveChatHistory(updatedHistory, role as 'teacher' | 'student');
      const response = await aiStudyBotService.askAI(text, updatedHistory);
      if (accountRef.current !== account) return;
      const newHistory = [...updatedHistory, response];
      setMessages(newHistory);
      await aiStudyBotService.saveChatHistory(newHistory, role as 'teacher' | 'student');
    } catch (err: unknown) {
      if (accountRef.current === account) {
        setChatError(err instanceof Error ? err.message : 'Unable to complete request.');
        setInputQuery(text);
      }
    } finally {
      sendingRef.current = false;
      setIsLoading(false);
    }
  };

  const handleActionClick = async (action: AIChatAction) => {
    const result = aiStudyBotService.executeAction(action.actionType);
    const actionMsg: AIChatMessage = {
      id: `msg_act_${Date.now()}`,
      sender: 'assistant',
      text: result.messageText,
      actionExecuted: result.actionExecuted,
      timestamp: new Date().toISOString(),
    };
    const updated = [...messages, actionMsg];
    setMessages(updated);
    await aiStudyBotService.saveChatHistory(updated, role as 'teacher' | 'student');
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId('copy-unavailable');
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  // Helper to render markdown-formatted text (tables, headings, bullets, code, Urdu RTL)
  const renderFormattedText = (content: string) => {
    const blocks = content.split('\n\n');
    return (
      <div className="space-y-2.5 leading-relaxed select-text">
        {blocks.map((block, bIdx) => {
          const trimmed = block.trim();
          const hasUrdu = /[\u0600-\u06FF]/.test(trimmed);
          const isMostlyUrdu = hasUrdu && !/[a-zA-Z]{4,}/.test(trimmed.replace(/\*\*|\*/g, ''));

          // Markdown Table rendering (| col1 | col2 |)
          if (trimmed.includes('\n') && trimmed.split('\n')[0].trim().startsWith('|')) {
            const rows = trimmed
              .split('\n')
              .map((r) => r.trim())
              .filter((r) => r.startsWith('|') && !/^\|[\s\-:|]+\|$/.test(r));
            if (rows.length >= 2) {
              const parseRow = (row: string) =>
                row
                  .replace(/^\|/, '')
                  .replace(/\|$/, '')
                  .split('|')
                  .map((c) => c.trim());
              const headers = parseRow(rows[0]);
              const bodyRows = rows.slice(1).map(parseRow);
              return (
                <div key={bIdx} className="overflow-x-auto rounded-xl border border-zinc-200 my-1">
                  <table className="w-full text-[11px] text-left border-collapse">
                    <thead className="bg-emerald-50 text-emerald-950 font-bold">
                      <tr>
                        {headers.map((h, hIdx) => (
                          <th key={hIdx} className="px-2.5 py-1.5 border-b border-zinc-200">
                            {parseInlineMarkdown(h)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {bodyRows.map((cols, rIdx) => (
                        <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-zinc-50/70'}>
                          {cols.map((c, cIdx) => (
                            <td key={cIdx} className="px-2.5 py-1.5 border-b border-zinc-100 text-zinc-800">
                              {parseInlineMarkdown(c)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }
          }

          // Bullet or numbered lines
          const lines = trimmed.split('\n');
          if (lines.every((l) => /^[•\-*]\s/.test(l.trim()) || /^\d+\.\s/.test(l.trim()) || l.trim().startsWith('↳'))) {
            return (
              <ul
                key={bIdx}
                className={`space-y-1 list-none ${isMostlyUrdu ? 'font-urdu text-right dir-rtl text-[13px]' : 'pl-0.5'}`}
              >
                {lines.map((line, lIdx) => {
                  const cleanLine = line.trim().replace(/^[•\-*]\s*/, '');
                  return (
                    <li key={lIdx} className="flex items-start gap-1.5">
                      {!isMostlyUrdu && !/^\d+\./.test(cleanLine) && !cleanLine.startsWith('↳') && (
                        <span className="text-emerald-600 font-bold shrink-0 mt-0.5">•</span>
                      )}
                      <span className="flex-1">{parseInlineMarkdown(cleanLine)}</span>
                    </li>
                  );
                })}
              </ul>
            );
          }

          // Headings (### or ##)
          if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
            const headingText = trimmed.replace(/^#{2,3}\s+/, '');
            return (
              <h5
                key={bIdx}
                className={`text-xs font-bold text-emerald-900 pt-1 ${
                  isMostlyUrdu ? 'font-urdu text-right dir-rtl text-sm' : ''
                }`}
              >
                {parseInlineMarkdown(headingText)}
              </h5>
            );
          }

          return (
            <p
              key={bIdx}
              className={`whitespace-pre-line ${
                isMostlyUrdu ? 'font-urdu text-right dir-rtl text-[13px] leading-loose' : ''
              }`}
            >
              {parseInlineMarkdown(trimmed)}
            </p>
          );
        })}
      </div>
    );
  };

  // Parse inline bold **text**, italic *text*, and inline code `code`
  const parseInlineMarkdown = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-bold text-zinc-950">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={i} className="px-1.5 py-0.5 rounded bg-zinc-100 text-emerald-800 font-mono text-[10px]">
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
      {!isOpen && (
        <button
          type="button"
          onClick={() => { window.dispatchEvent(new Event('studyhub_open_chat')); setIsOpen(true); }}
          className="group relative flex items-center gap-2.5 rounded-full bg-[#123b31] hover:bg-[#174b3d] text-white pl-2.5 pr-4 py-2.5 shadow-xl shadow-emerald-950/25 ring-1 ring-white/20 transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
          aria-label="Open Academic Chat"
          title="Open Academic Chat & AI Copilot"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-400 text-[#10372d] shadow-inner">
            <MessageSquare className="h-4.5 w-4.5 transition-transform group-hover:scale-110" />
          </span>
          <span className="text-left leading-tight">
            <span className="block text-xs font-bold">Study Hub AI</span>
            <span className="block text-[10px] text-emerald-100/75">Ask for study help</span>
          </span>
          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-emerald-300 ring-2 ring-[#123b31]" />
        </button>
      )}

      {isOpen && (
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="false"
          aria-label="Study Hub AI chat"
          className={`fixed inset-0 sm:inset-auto sm:bottom-5 sm:right-5 ${expanded ? "sm:w-[min(760px,calc(100vw-2.5rem))] sm:h-[calc(100dvh-2.5rem)]" : "sm:w-[460px] sm:max-w-[calc(100vw-2.5rem)] sm:h-[min(720px,calc(100dvh-2.5rem))]"} bg-[#f7faf8] sm:rounded-[28px] border border-zinc-200 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-5 duration-200 z-50 text-zinc-900 font-sans`}
        >
          <div className="px-4 py-3.5 bg-[#123b31] text-white border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-emerald-300 text-[#123b31] flex items-center justify-center shrink-0 shadow-sm">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-sm font-bold text-white truncate">Study Hub AI</h4>
                  <span className="w-2 h-2 rounded-full bg-emerald-300 shrink-0" />
                </div>
                <p className="text-[10px] text-emerald-100/75 truncate">
                  {aiConfig.provider === 'offline'
                    ? 'Built-in syllabus assistant'
                    : 'Your study companion · private saved conversations'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Compact chat' : 'Expand chat'} className="hidden sm:block p-2 rounded-xl hover:bg-white/10">{expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
              <button
                type="button"
                onClick={() => { setShowMemory(false); setShowConfigDrawer(!showConfigDrawer); }}
                className="p-2 rounded-xl text-emerald-50 hover:bg-white/10 transition-colors cursor-pointer"
                title="AI settings"
                aria-label="Open AI settings"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => { setShowConfigDrawer(false); setMemoryNotes(aiStudyBotService.getMemoryNotes()); setShowMemory(!showMemory); }}
                className="p-2 rounded-xl text-emerald-50 hover:bg-white/10 transition-colors cursor-pointer"
                title="Manage study memory"
                aria-label="Manage study memory"
              >
                <Brain className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-xl text-emerald-50 hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showMemory && <div className="p-4 bg-white border-b border-zinc-200 space-y-2">
            <label htmlFor="study-memory" className="text-sm font-semibold text-zinc-900">Your study memory</label>
            <p className="text-xs text-zinc-600">Save your preferred language, subjects and learning goals. Relevant earlier messages are also recalled automatically. Avoid passwords or private credentials.</p>
            <textarea id="study-memory" value={memoryNotes} onChange={e => setMemoryNotes(e.target.value)} maxLength={1200} rows={3} className="w-full rounded-xl border border-zinc-300 p-3 text-sm text-zinc-900 bg-zinc-50" placeholder="For example: Explain in Roman Urdu, with short Computer Science examples." />
            <div className="flex items-center justify-between text-xs text-zinc-500"><span>{memoryNotes.length}/1200 · Saved to your account</span><button type="button" disabled={memorySaving} onClick={handleSaveMemory} className="rounded-lg bg-emerald-700 px-3 py-2 text-white disabled:opacity-50">{memorySaving ? 'Saving…' : 'Save memory'}</button></div>
          </div>}
          {chatError && <div role="alert" className="px-4 py-3 bg-rose-50 text-rose-800 text-xs border-b border-rose-200">{chatError} Your message is in the composer; you can retry.</div>}
          {showConfigDrawer && (
            <div className="p-3.5 bg-[#183e34] text-white border-b border-white/10 text-xs space-y-3 animate-in slide-in-from-top duration-150 shrink-0">
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5 text-zinc-100">
                  <Settings className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Secure AI settings</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowConfigDrawer(false)}
                  className="p-1 text-zinc-300 hover:text-white rounded-md cursor-pointer"
                  aria-label="Close AI settings"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-[11px] text-emerald-50/80 leading-relaxed">
                Gemini credentials are kept in Supabase server secrets. This browser does not store or send provider API keys.
              </p>
              <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-emerald-50">Model: gemini-2.5-flash · managed securely on the server</p>

              {testFeedback.message && (
                <div className={`p-2 rounded-xl text-[11px] font-medium flex items-center gap-1.5 ${testFeedback.status === 'success' ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30' : testFeedback.status === 'error' ? 'bg-rose-500/20 text-rose-200 border border-rose-500/30' : 'bg-zinc-800 text-zinc-300 border border-white/10'}`}>
                  {testFeedback.status === 'success' ? <Check className="w-3.5 h-3.5 shrink-0" /> : testFeedback.status === 'error' ? <AlertCircle className="w-3.5 h-3.5 shrink-0" /> : <span className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin shrink-0" />}
                  <span className="leading-tight">{testFeedback.message}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={() => setShowConfigDrawer(false)} className="px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer">Cancel</button>
                <button type="button" onClick={handleTestAndSaveConfig} disabled={testFeedback.status === 'testing'} className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#10372d] font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50">{testFeedback.status === 'testing' ? 'Testing…' : 'Test secure connection'}</button>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-gradient-to-b from-[#f5faf7] to-[#f8faf9]" aria-live="polite">
            {(messages.length === 0 || (messages.length === 1 && messages[0]?.id.startsWith('msg_welcome_'))) && (
              <div className="rounded-3xl bg-white border border-emerald-100 p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Sparkles className="h-5 w-5" /></span>
                  <div>
                    <p className="text-sm font-bold text-zinc-900">What would you like help with?</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">Ask in English, Urdu, or Roman Urdu. Your private chat is saved to your account.</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {(isTeacher ? [
                    { label: "Today's test", query: 'aaj ka test kya hai', route: '', icon: CalendarDays },
                    { label: 'Review submissions', query: '', route: '/submissions', icon: ClipboardCheck },
                    { label: 'Student roster', query: '', route: '/students', icon: Users },
                    { label: 'Marking guide', query: '30 marks test paper pattern batao', route: '', icon: ChartNoAxesCombined },
                  ] : [
                    { label: "Today's test", query: 'aaj ka test kya hai', route: '', icon: CalendarDays },
                    { label: 'My results', query: '', route: '/results', icon: ChartNoAxesCombined },
                    { label: 'Attendance', query: 'meri attendance status batao', route: '', icon: ClipboardCheck },
                    { label: 'Explain a topic', query: 'Bus topology aur Star topology mein farq batao', route: '', icon: BookOpen },
                  ]).map((prompt) => {
                    const Icon = prompt.icon;
                    return <button key={prompt.label} type="button" onClick={() => prompt.route ? handleOpenFeature(prompt.route) : handleSendMessage(prompt.query)} className="flex min-h-12 items-center gap-2 rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-left text-[11px] font-semibold text-zinc-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 active:scale-[.98] cursor-pointer"><Icon className="h-4 w-4 shrink-0 text-emerald-700" />{prompt.label}</button>;
                  })}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                {msg.id.startsWith('msg_welcome_') ? null : (
                  <>
                    {msg.actionExecuted && (
                      <div className="mb-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold flex items-center gap-1 max-w-[85%]"><Zap className="w-3 h-3 text-emerald-600 shrink-0" /><span>{msg.actionExecuted}</span></div>
                    )}

                    {msg.sender === 'user' ? (
                      <div className="max-w-[88%] rounded-2xl rounded-br-md px-3.5 py-2.5 bg-[#176b53] text-white shadow-sm">
                        <div className="text-xs leading-relaxed font-normal whitespace-pre-line select-text">{msg.text}</div>
                        <div className="text-[9px] text-emerald-100/75 text-right mt-1 font-mono">{new Date(msg.timestamp).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",timeZone:"Asia/Karachi"})}</div>
                      </div>
                    ) : (
                      <div className="max-w-[94%] rounded-2xl rounded-bl-md p-3.5 bg-white border border-zinc-200 text-zinc-900 shadow-sm">
                        <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-zinc-100 text-[10px]">
                          <span className="text-emerald-700 font-bold flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-emerald-600 shrink-0" /><span>{msg.sourceLabel || 'Study Hub AI'}</span></span>
                          <span className="text-zinc-400 font-mono text-[9px]">{new Date(msg.timestamp).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",timeZone:"Asia/Karachi"})}</span>
                        </div>
                        <div className="text-xs text-zinc-900 leading-relaxed font-normal">{renderFormattedText(msg.text)}</div>
                        {msg.urduText && <div className="mt-2.5 pt-2 border-t border-zinc-100"><p className="font-urdu text-[13px] text-zinc-900 leading-relaxed text-right dir-rtl whitespace-pre-line font-medium">{msg.urduText}</p></div>}
                        {msg.actions && msg.actions.length > 0 && <div className="mt-2.5 pt-2 border-t border-zinc-100 flex flex-wrap gap-1.5">{msg.actions.map((act) => <button key={act.id} type="button" onClick={() => handleActionClick(act)} className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold transition-all flex items-center gap-1 shadow-xs cursor-pointer active:scale-95"><Zap className="w-3 h-3 text-emerald-600" /><span>{act.label}</span></button>)}</div>}
                        <div className="mt-2 flex items-center justify-end text-[10px] pt-1.5 border-t border-zinc-100">
                          <button type="button" onClick={() => handleCopyText(msg.id, msg.text)} className="text-zinc-400 hover:text-zinc-700 flex items-center gap-1 cursor-pointer transition-colors" aria-label="Copy answer">
                            {copiedId === msg.id ? <><CheckCheck className="w-3 h-3 text-emerald-600" /><span className="text-[9px] text-emerald-600 font-semibold">Copied</span></> : copiedId === 'copy-unavailable' ? <span className="text-[9px] text-rose-600">Clipboard unavailable</span> : <><Copy className="w-3 h-3" /><span className="text-[9px]">Copy</span></>}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}

            {isLoading && <div className="flex items-center gap-2 bg-white border border-zinc-200 px-3.5 py-2.5 rounded-2xl rounded-bl-md shadow-sm w-fit"><span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.3s]"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.15s]"></span><span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce"></span><span className="text-[10px] text-zinc-500 font-medium ml-1">Thinking…</span></div>}
            <div ref={messagesEndRef} />
          </div>

          <div className="px-3 py-2 bg-white border-t border-zinc-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider shrink-0 flex items-center gap-1"><Zap className="w-3 h-3 text-amber-500" />Try</span>
            {[
              { label: 'Today', query: 'aaj ka test kya hai', route: '' },
              { label: 'Tomorrow', query: 'kal ka test konsa hai', route: '' },
              ...(isTeacher ? [
                { label: 'Review work', query: '', route: '/submissions' },
                { label: 'Students', query: '', route: '/students' },
              ] : [{ label: 'My results', query: '', route: '/results' }]),
              { label: 'Topic help', query: 'Bus topology aur Star topology mein farq batao', route: '' },
              ...(!isTeacher ? [{ label: 'Attendance', query: 'meri attendance status batao', route: '' }] : []),
            ].map((chip) => <button key={chip.label} type="button" onClick={() => chip.route ? handleOpenFeature(chip.route) : handleSendMessage(chip.query)} className="px-3 py-1.5 rounded-full bg-[#f6f8f7] hover:bg-emerald-50 text-zinc-700 hover:text-emerald-800 border border-zinc-200 hover:border-emerald-300 text-[10px] font-semibold transition-all whitespace-nowrap cursor-pointer">{chip.label}</button>)}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }} className="px-3 pb-3 pt-2 bg-white shrink-0">
            <div className="flex items-end gap-2 rounded-[20px] border border-zinc-200 bg-[#f7f9f8] p-1.5 pl-3 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10 transition">
              <textarea
                ref={inputRef}
                rows={2}
                maxLength={4000}
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); handleSendMessage(); } }}
                placeholder="Message in English or Roman Urdu…"
                aria-label="Message Study Hub AI"
                className="max-h-28 min-h-10 flex-1 resize-y bg-transparent py-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
              <button type="submit" disabled={!inputQuery.trim() || isLoading} className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#176b53] text-white transition hover:bg-[#125741] disabled:opacity-40 active:scale-95 shrink-0 cursor-pointer" aria-label="Send message" title="Send message (Enter)">
                <Send className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-1.5 px-2 text-[9px] text-zinc-400">{messages.length} saved messages · Enter to send · Shift + Enter for a new line</p>
          </form>
        </section>
      )}
    </div>
  );
};
