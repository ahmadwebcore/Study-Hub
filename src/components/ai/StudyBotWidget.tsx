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
  RotateCcw,
  Key,
  AlertCircle,
  Eye,
  EyeOff,
  Check,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  aiStudyBotService,
  AIChatMessage,
  AIChatAction,
  AIProviderConfig,
} from '../../services/aiStudyBotService';

export const StudyBotWidget: React.FC = () => {
  const { role } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline Key & Model Configuration Drawer state
  const [showConfigDrawer, setShowConfigDrawer] = useState(false);
  const [aiConfig, setAiConfig] = useState<AIProviderConfig>(() =>
    aiStudyBotService.loadConfig()
  );
  const [keyInput, setKeyInput] = useState<string>(() => aiConfig.apiKey || '');
  const [showKeyPassword, setShowKeyPassword] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{
    status: 'idle' | 'testing' | 'success' | 'error';
    message: string;
    latencyMs?: number;
  }>({ status: 'idle', message: '' });

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadAllChatData = () => {
    setMessages(aiStudyBotService.getChatHistory(role as 'teacher' | 'student'));
    const freshConfig = aiStudyBotService.loadConfig();
    setAiConfig(freshConfig);
    setKeyInput(freshConfig.apiKey || '');
  };

  useEffect(() => {
    loadAllChatData();
  }, [role]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    }
  }, [messages, isOpen]);

  const handleDirectSaveConfig = () => {
    const targetConfig: AIProviderConfig = {
      ...aiConfig,
      apiKey: keyInput.trim(),
    };
    aiStudyBotService.saveConfig(targetConfig);
    setAiConfig(targetConfig);
    setTestFeedback({
      status: 'success',
      message: 'Key saved & activated directly in browser storage.',
    });
    setTimeout(() => {
      setShowConfigDrawer(false);
      setTestFeedback({ status: 'idle', message: '' });
    }, 1500);
  };

  const handleTestAndSaveConfig = async () => {
    setTestFeedback({ status: 'testing', message: 'Testing live connection to API...' });
    const targetConfig: AIProviderConfig = {
      ...aiConfig,
      apiKey: keyInput.trim(),
    };

    // Save key immediately so user never loses it
    aiStudyBotService.saveConfig(targetConfig);
    setAiConfig(targetConfig);

    const res = await aiStudyBotService.testConnection(targetConfig);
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
        message: `${res.message} (Key saved anyway in storage)`,
      });
    }
  };

  const handleClearChat = () => {
    aiStudyBotService.clearChatHistory(role as 'teacher' | 'student');
    setMessages(aiStudyBotService.getChatHistory(role as 'teacher' | 'student'));
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputQuery).trim();
    if (!text || isLoading) return;

    // AI Academic Copilot Mode
    const userMsg: AIChatMessage = {
      id: `msg_u_${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setInputQuery('');
    setIsLoading(true);

    try {
      const response = await aiStudyBotService.askAI(text, updatedHistory);
      const newHistory = [...updatedHistory, response];
      setMessages(newHistory);
      aiStudyBotService.saveChatHistory(newHistory, role as 'teacher' | 'student');
    } catch (err: any) {
      const fallbackMsg: AIChatMessage = {
        id: `msg_err_${Date.now()}`,
        sender: 'assistant',
        text: `⚠️ **Connection Error**: ${err?.message || 'Unable to complete request'}. Please verify your API Key via the Settings (⚙️) button above.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages([...updatedHistory, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionClick = (action: AIChatAction) => {
    const result = aiStudyBotService.executeAction(action.actionType);
    const actionMsg: AIChatMessage = {
      id: `msg_act_${Date.now()}`,
      sender: 'assistant',
      text: result.messageText,
      actionExecuted: result.actionExecuted,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const updated = [...messages, actionMsg];
    setMessages(updated);
    aiStudyBotService.saveChatHistory(updated, role as 'teacher' | 'student');
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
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
      {/* WhatsApp-Style Clean Floating Launcher Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group relative flex items-center justify-center w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#20ba5a] text-white shadow-xl hover:shadow-2xl shadow-emerald-950/30 transition-all duration-200 hover:scale-110 active:scale-95 border-2 border-white/40 cursor-pointer"
          aria-label="Open Academic Chat"
          title="Open Academic Chat & AI Copilot"
        >
          {/* WhatsApp-style message bubble icon */}
          <MessageSquare className="w-6 h-6 text-white drop-shadow-xs fill-white/20 transition-transform group-hover:scale-105" />

          {/* Pulse Ripple & Live Dot */}
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white shadow-xs">
            1
          </span>
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-400 animate-ping opacity-75" />
        </button>
      )}

      {/* Modern Slide-over Chat Box */}
      {isOpen && (
        <div className="fixed inset-2 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[440px] sm:h-[640px] h-[92vh] max-h-[92vh] sm:max-h-[88vh] bg-white rounded-3xl border border-zinc-200 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom-5 duration-200 z-50 text-zinc-900 font-sans">
          {/* Header */}
          <div className="px-4 py-3 bg-zinc-950 text-white border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-400">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-xs font-bold text-white truncate">
                    Global Science Academy
                  </h4>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                </div>
                <p className="text-[10px] text-zinc-400 truncate">
                  AI Academic Copilot &bull; Live 24/7
                </p>
              </div>
            </div>

            {/* Header Action Tools */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Active Model / Key Pill */}
              <button
                type="button"
                onClick={() => setShowConfigDrawer(!showConfigDrawer)}
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  aiConfig.apiKey
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                }`}
                title="Configure OpenAI API Key & Model"
              >
                <Zap className="w-3 h-3 text-emerald-400" />
                <span className="truncate max-w-[100px]">
                  {aiConfig.provider === 'gemini'
                    ? aiConfig.model || 'gemini-2.5-flash'
                    : aiConfig.model || aiConfig.provider}
                </span>
                <Settings className="w-3 h-3 opacity-70" />
              </button>

              {/* Clear Chat Button */}
              <button
                type="button"
                onClick={handleClearChat}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title="Clear chat history"
                aria-label="Clear chat history"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close Chat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Inline API Key & Model Configuration Drawer */}
          {showConfigDrawer && (
            <div className="p-3.5 bg-zinc-900 text-white border-b border-white/10 text-xs space-y-3 animate-in slide-in-from-top duration-150 shrink-0">
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5 text-zinc-200">
                  <Key className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Real-Time OpenAI / Gemini Key Setup</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowConfigDrawer(false)}
                  className="p-1 text-zinc-400 hover:text-white rounded-md cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Provider & Model Selectors */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">
                    AI Provider
                  </label>
                  <select
                    value={aiConfig.provider}
                    onChange={(e) => {
                      const newP = e.target.value as any;
                      setAiConfig({
                        ...aiConfig,
                        provider: newP,
                        model: newP === 'gemini' ? 'gemini-2.5-flash' : newP === 'openai' ? 'gpt-4o-mini' : 'offline-kb',
                      });
                    }}
                    className="w-full bg-zinc-800 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium"
                  >
                    <option value="gemini">Google Gemini (Active)</option>
                    <option value="offline">Local Syllabus Engine (0ms)</option>
                    <option value="openai">OpenAI</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 mb-1">
                    Model Target
                  </label>
                  {aiConfig.provider === 'gemini' ? (
                    <select
                      value={aiConfig.model || 'gemini-2.5-flash'}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, model: e.target.value })
                      }
                      className="w-full bg-zinc-800 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium font-mono"
                    >
                      <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended)</option>
                      <option value="gemini-2.0-flash">gemini-2.0-flash (Fast)</option>
                      <option value="gemini-2.5-pro">gemini-2.5-pro (Deep Reasoning)</option>
                    </select>
                  ) : aiConfig.provider === 'openai' ? (
                    <select
                      value={aiConfig.model || 'gpt-4o-mini'}
                      onChange={(e) =>
                        setAiConfig({ ...aiConfig, model: e.target.value })
                      }
                      className="w-full bg-zinc-800 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-medium font-mono"
                    >
                      <option value="gpt-4o-mini">gpt-4o-mini (Recommended)</option>
                      <option value="gpt-4o">gpt-4o (Flagship)</option>
                      <option value="o3-mini">o3-mini (Reasoning)</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      disabled
                      value="offline-kb"
                      className="w-full bg-zinc-800 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-zinc-400 font-mono"
                    />
                  )}
                </div>
              </div>

              {/* API Key Input */}
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 mb-1">
                  {aiConfig.provider === 'gemini'
                    ? 'Gemini API Key (AQ... or AIza...)'
                    : 'OpenAI API Key (sk-...)'}
                </label>
                <div className="relative">
                  <input
                    type={showKeyPassword ? 'text' : 'password'}
                    placeholder={
                      aiConfig.provider === 'gemini'
                        ? 'AIzaSy... or Gemini API Key'
                        : 'sk-proj-...'
                    }
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    className="w-full bg-zinc-800 border border-white/10 rounded-xl pl-3 pr-9 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKeyPassword(!showKeyPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    {showKeyPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Feedback status */}
              {testFeedback.message && (
                <div
                  className={`p-2 rounded-xl text-[11px] font-medium flex items-center gap-1.5 ${
                    testFeedback.status === 'success'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : testFeedback.status === 'error'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-zinc-800 text-zinc-300 border border-white/10'
                  }`}
                >
                  {testFeedback.status === 'success' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : testFeedback.status === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  ) : (
                    <span className="w-3.5 h-3.5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin shrink-0" />
                  )}
                  <span className="leading-tight">{testFeedback.message}</span>
                </div>
              )}

              {/* Save & Test Button */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowConfigDrawer(false)}
                  className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDirectSaveConfig}
                  className="px-3 py-1.5 rounded-xl bg-zinc-700 hover:bg-zinc-600 text-white font-medium text-xs transition-colors cursor-pointer"
                  title="Save key immediately into browser storage without testing"
                >
                  Save Directly
                </button>
                <button
                  type="button"
                  onClick={handleTestAndSaveConfig}
                  disabled={testFeedback.status === 'testing'}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {testFeedback.status === 'testing' ? 'Verifying...' : 'Test & Save'}
                </button>
              </div>
            </div>
          )}

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#F8FAF9]">
            {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {/* Action Executed Banner */}
                  {msg.actionExecuted && (
                    <div className="mb-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold flex items-center gap-1 max-w-[85%]">
                      <Zap className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>{msg.actionExecuted}</span>
                    </div>
                  )}

                  {msg.sender === 'user' ? (
                    // User Question: Clean, simple, modern bubble aligned right
                    <div className="max-w-[85%] rounded-2xl rounded-br-xs px-3.5 py-2.5 bg-emerald-600 text-white shadow-xs">
                      <div className="text-xs leading-relaxed font-normal whitespace-pre-line select-text">
                        {msg.text}
                      </div>
                      <div className="text-[9px] text-emerald-100/75 text-right mt-1 font-mono">
                        {msg.timestamp}
                      </div>
                    </div>
                  ) : (
                    // Assistant Answer: Clean, clear card aligned left
                    <div className="max-w-[90%] rounded-2xl rounded-bl-xs p-3.5 bg-white border border-zinc-200/90 text-zinc-900 shadow-2xs">
                      <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-zinc-100 text-[10px]">
                        <span className="text-emerald-700 font-bold flex items-center gap-1.5">
                          <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>{msg.sourceLabel || 'AI Copilot'}</span>
                        </span>
                        <span className="text-zinc-400 font-mono text-[9px]">
                          {msg.timestamp}
                        </span>
                      </div>

                      {/* Answer Content */}
                      <div className="text-xs text-zinc-900 leading-relaxed font-normal">
                        {renderFormattedText(msg.text)}
                      </div>

                      {/* Urdu Nastaliq Content if present */}
                      {msg.urduText && (
                        <div className="mt-2.5 pt-2 border-t border-zinc-100 space-y-1">
                          <p className="font-urdu text-[13px] text-zinc-900 leading-relaxed text-right dir-rtl whitespace-pre-line font-medium">
                            {msg.urduText}
                          </p>
                        </div>
                      )}

                      {/* Interactive Actions if specifically provided */}
                      {msg.actions && msg.actions.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-zinc-100 flex flex-wrap gap-1.5">
                          {msg.actions.map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => handleActionClick(act)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold transition-all flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95"
                            >
                              <Zap className="w-3 h-3 text-emerald-600" />
                              <span>{act.label}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Copy Action */}
                      <div className="mt-2 flex items-center justify-end text-[10px] pt-1.5 border-t border-zinc-100">
                        <button
                          type="button"
                          onClick={() => handleCopyText(msg.id, msg.text)}
                          className="text-zinc-400 hover:text-zinc-700 flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <CheckCheck className="w-3 h-3 text-emerald-600" />
                              <span className="text-[9px] text-emerald-600 font-semibold">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span className="text-[9px]">Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

            {isLoading && (
              <div className="flex items-center gap-2 bg-white border border-zinc-200/80 px-3.5 py-2.5 rounded-2xl rounded-bl-xs shadow-2xs w-fit">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.3s]"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.15s]"></span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce"></span>
                <span className="text-[10px] text-zinc-500 font-medium ml-1">
                  Thinking...
                </span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Prompt Chips (Sleek Horizontal Scroll Bar) */}
          <div className="px-3 py-2 bg-zinc-50 border-t border-zinc-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 text-xs">
            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider shrink-0 flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-500" />
              Quick:
            </span>
            {[
              { label: '📝 Aaj Ka Test', query: 'aaj ka test kya hai' },
              { label: '📆 Kal Ka Test', query: 'kal ka test konsa hai' },
              { label: '📅 Timetable', query: '15-week timetable aur schedule batao' },
              { label: '📊 Mere Marks', query: 'mere marks kitne hain' },
              { label: '💡 Bus vs Star', query: 'Bus topology aur Star topology mein farq batao' },
              { label: '📖 Economics', query: 'Qanoon e Talab aur Economics definitions batao' },
              { label: '🦴 Physical Ed', query: 'Physical Education bones aur joints Urdu mein samjhao' },
              { label: '✂️ Redacted Syllabus', query: 'redacted smart syllabus kya hai' },
              { label: '🔓 Unlock Test', query: 'unlock test' },
              { label: '🟢 Mark Hazri', query: 'mark attendance' },
            ].map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(chip.query)}
                className="px-2.5 py-1 rounded-full bg-white hover:bg-emerald-50 text-zinc-700 hover:text-emerald-800 border border-zinc-200 hover:border-emerald-300 text-[10px] font-semibold transition-all whitespace-nowrap cursor-pointer shadow-2xs active:scale-95"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Modern Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="p-3 bg-white border-t border-zinc-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              placeholder="Sawal poochhein ya action dein (e.g. bus topology, schedule, unlock test)..."
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border border-zinc-200 bg-zinc-50 focus:bg-white focus:outline-none focus:border-emerald-600 text-zinc-900 placeholder:text-zinc-400 transition-all"
            />
            <button
              type="submit"
              disabled={!inputQuery.trim() || isLoading}
              className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-all shadow-xs active:scale-95 shrink-0 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
