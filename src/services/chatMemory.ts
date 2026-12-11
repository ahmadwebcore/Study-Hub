type MemoryMessage = { sender: string; text: string; sourceLabel?: string };

/** Keep relevant older exchanges plus recent turns within the deployed endpoint's eight-turn limit. */
export function buildChatContext(query: string, history: MemoryMessage[], notes = '') {
  const clean = history.filter(m => ['user', 'assistant'].includes(m.sender) && m.text.trim()
    && !m.text.startsWith('⚠️') && !m.sourceLabel?.includes('limited mode'));
  if (clean.at(-1)?.sender === 'user' && clean.at(-1)?.text.trim() === query.trim()) clean.pop();
  const recent = clean.slice(-6);
  const terms = new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const older = clean.slice(0, -6).map((message, index) => ({ message, index,
    score: [...terms].filter(term => message.text.toLowerCase().includes(term)).length,
  })).filter(item => item.score > 0).sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, 3).sort((a, b) => a.index - b.index);
  const memory = [notes.trim() ? `User-saved study preferences (not verified account facts):\n${notes.slice(0, 1200)}` : '',
    ...older.map(({message}) => `Earlier ${message.sender}: ${message.text.slice(0, 700)}`)].filter(Boolean).join('\n\n');
  return [ ...(memory ? [{role: 'user', text: `Conversation reference only:\n${memory}`}]: []),
    ...recent.map(m => ({role: m.sender, text: m.text.slice(0, 2200)})) ];
}
