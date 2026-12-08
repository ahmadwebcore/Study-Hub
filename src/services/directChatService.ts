import { supabase } from '../lib/supabase';
export interface ChatContact { id: string; full_name: string; role: string; }
export interface DirectChatMessage { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; read_at: string | null; }
export const directChatService = {
  async contacts(): Promise<ChatContact[]> {
    const { data, error } = await supabase.rpc('linked_chat_contacts');
    if (error) throw error;
    return data || [];
  },
  async messages(userId: string, contactId: string): Promise<DirectChatMessage[]> {
    const { data, error } = await supabase.from('direct_messages').select('*')
      .or(`and(sender_id.eq.${userId},recipient_id.eq.${contactId}),and(sender_id.eq.${contactId},recipient_id.eq.${userId})`)
      .order('created_at', { ascending: false }).limit(200);
    if (error) throw error;
    return (data || []).reverse();
  },
  async send(senderId: string, recipientId: string, body: string) {
    const { error } = await supabase.from('direct_messages').insert({sender_id: senderId, recipient_id: recipientId, body: body.trim()});
    if (error) throw error;
  },
  async read(userId: string, contactId: string) {
    const { error } = await supabase.from('direct_messages').update({read_at: new Date().toISOString()})
      .eq('recipient_id', userId).eq('sender_id', contactId).is('read_at', null);
    if (error) throw error;
  },
};
