import React, { useEffect, useState } from 'react';
import { Send, MessageSquare } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { directChatService, ChatContact, DirectChatMessage } from '../../services/directChatService';
import { supabase } from '../../lib/supabase';
export const DirectChatPage: React.FC = () => {
  const { user } = useAuth();
  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [contactId, setContactId] = useState('');
  const [messages, setMessages] = useState<DirectChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => {
    let active = true;
    directChatService.contacts().then(rows => { if (active) { setContacts(rows); setContactId(rows[0]?.id || ''); } }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    setMessages([]);
    if (!user || !contactId) return;
    let active = true;
    const refresh = async () => {
      try { const rows = await directChatService.messages(user.id, contactId); if (!active) return; setMessages(rows); await directChatService.read(user.id, contactId); }
      catch (err) { if (active) setError(err instanceof Error ? err.message : 'Could not load conversation.'); }
    };
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    const channel = supabase.channel(`chat-${user.id}-${contactId}`).on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'direct_messages'}, () => void refresh()).subscribe();
    return () => { active = false; clearInterval(timer); void supabase.removeChannel(channel); };
  }, [user?.id, contactId]);
  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !contactId || !draft.trim() || sending) return;
    setSending(true); setError('');
    try { await directChatService.send(user.id, contactId, draft); setDraft(''); setMessages(await directChatService.messages(user.id, contactId)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Message was not sent.'); }
    finally { setSending(false); }
  };
  return <section className="overflow-hidden rounded-2xl border border-white/10 bg-white text-slate-900 shadow-xl">
    <div className="border-b border-slate-100 p-6"><h1 className="flex items-center gap-3 text-xl font-bold"><MessageSquare className="text-emerald-600"/>Messages</h1><p className="mt-2 text-sm text-slate-500">Conversations with your connected teacher and students.</p></div>
    {error && <p role="alert" className="m-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    <div className="grid md:grid-cols-[240px_1fr]">
      <aside className="border-r border-slate-100 p-3">{contacts.map(contact => <button key={contact.id} onClick={() => {setContactId(contact.id); setError('');}} className={`mb-2 w-full rounded-xl p-4 text-left text-sm ${contact.id === contactId ? 'bg-emerald-50 text-emerald-900' : 'hover:bg-slate-50'}`}><span className="block font-semibold">{contact.full_name}</span><span className="text-xs capitalize">{contact.role}</span></button>)}{!contacts.length && <p className="p-3 text-sm text-slate-500">No connected contacts available.</p>}</aside>
      <div><div className="h-[440px] space-y-4 overflow-y-auto p-5" aria-live="polite">{messages.map(message => <article key={message.id} className={`max-w-[85%] rounded-2xl p-4 ${message.sender_id === user?.id ? 'ml-auto bg-emerald-700 text-white' : 'bg-slate-100 text-slate-800'}`}><p className="whitespace-pre-wrap break-words text-sm">{message.body}</p><time className="mt-2 block text-[10px] opacity-70" dateTime={message.created_at}>{new Date(message.created_at).toLocaleString()}</time></article>)}{contactId && !messages.length && <p className="py-20 text-center text-sm text-slate-500">No messages yet. Start the conversation below.</p>}</div>
      <form onSubmit={send} className="flex gap-3 border-t border-slate-100 p-4"><input aria-label="Message" maxLength={5000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a message…" disabled={!contactId} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm"/><button disabled={sending || !contactId || !draft.trim()} className="rounded-xl bg-emerald-700 px-5 text-white disabled:opacity-40" aria-label="Send message"><Send size={18}/></button></form></div>
    </div>
  </section>;
};
