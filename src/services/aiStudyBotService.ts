import { supabase } from "../lib/supabase";
import { workspaceStore } from "./workspaceStore";
import { buildChatContext } from "./chatMemory";
export interface AIChatAction {
  id: string;
  label: string;
  actionType:
    | "reschedule_test"
    | "complete_today_task"
    | "check_marks"
    | "share_whatsapp"
    | "view_sprint_target"
    | "unlock_today_test"
    | "mark_attendance"
    | "resolve_schedule_issues"
    | "allow_retest"
    | "sync_google_sheet";
  details?: string;
}

export interface AIChatMessage {
  id: string;
  sender: "user" | "assistant" | "system";
  text: string;
  urduText?: string;
  analogy?: string;
  boardExamTips?: string[];
  codeSnippet?: string;
  actions?: AIChatAction[];
  actionExecuted?: string;
  sourceLabel?: string;
  timestamp: string;
  isStreaming?: boolean;
}

export interface AIProviderConfig {
  provider: "openai" | "gemini" | "anthropic" | "offline";
  apiKey: string;
  model: string;
}

export class AIStudyBotService {
  lastCloudError: string | null = null;
  loadConfig(): AIProviderConfig {
    const row = workspaceStore.list<AIProviderConfig>("ai_config")[0];
    return {
      provider: row?.provider === "offline" ? "offline" : "gemini",
      apiKey: "",
      model: "gemini-2.5-flash",
    };
  }
  async saveConfig(config: AIProviderConfig) {
    await workspaceStore.put("ai_config", {
      ...workspaceStore.list<Record<string, unknown>>("ai_config")[0],
      id: "settings",
      provider: config.provider === "offline" ? "offline" : "gemini",
      model: "gemini-2.5-flash",
    });
  }
  getCurrentUserContext() {
    return {
      role: workspaceStore.user?.role || ("student" as "teacher" | "student"),
      name: workspaceStore.user?.name || "",
    };
  }
  getMemoryNotes(): string {
    return workspaceStore.list<{ memoryNotes?: string }>('ai_config')[0]?.memoryNotes || '';
  }
  async saveMemoryNotes(memoryNotes: string) {
    await workspaceStore.put('ai_config', {
      ...workspaceStore.list<Record<string, unknown>>('ai_config')[0],
      id: 'settings', memoryNotes: memoryNotes.trim().slice(0, 1200),
    });
  }
  getChatHistory(_role?: "teacher" | "student"): AIChatMessage[] {
    return workspaceStore
      .list<AIChatMessage>("chat")
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }
  async saveChatHistory(
    history: AIChatMessage[],
    _role?: "teacher" | "student",
  ) {
    const account = workspaceStore.user?.id;
    if (!account) throw new Error('Sign in before saving your conversation.');
    const current = this.getChatHistory();
    for (const message of history) {
      if (workspaceStore.user?.id !== account) throw new Error('Account changed. Please reopen chat.');
      if (
        !current.some(
          (m) => m.id === message.id || m.id.endsWith(":" + message.id),
        )
      )
        await workspaceStore.put("chat", message);
    }
  }
  async clearChatHistory(_role?: "teacher" | "student") {
    for (const m of this.getChatHistory())
      await workspaceStore.remove("chat", m.id);
  }
  async testConnection(_config?: AIProviderConfig) {
    const start = performance.now();
    const { data, error } = await supabase.functions.invoke("study-hub-ai", {
      body: { action: "test" },
    });
    return {
      success: !error && Boolean(data?.success),
      message: data?.message || error?.message || "Connection failed",
      latencyMs: Math.round(performance.now() - start),
    };
  }
  executeAction(_action: AIChatAction["actionType"], _details?: string) {
    return {
      messageText:
        "Open the relevant dashboard page to review and confirm changes. The assistant has not changed your records.",
      actionExecuted: undefined,
    };
  }
  async askAI(
    query: string,
    history: AIChatMessage[] = [],
  ): Promise<AIChatMessage> {
    const { data, error } = await supabase.functions.invoke("study-hub-ai", {
      body: {
        query,
        mode: this.loadConfig().provider,
        history: buildChatContext(query, history, this.getMemoryNotes()),
      },
    });
    if (error || !data?.success)
      throw new Error(
        data?.message || error?.message || "Assistant unavailable",
      );
    this.lastCloudError = data.cloudError || null;
    return {
      id: crypto.randomUUID(),
      sender: "assistant",
      text: data.text,
      sourceLabel:
        data.source === "dashboard"
          ? "Live dashboard data (limited mode)"
          : "Gemini + live dashboard",
      timestamp: new Date().toISOString(),
    };
  }
}
export const aiStudyBotService = new AIStudyBotService();
