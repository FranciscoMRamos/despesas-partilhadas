import * as Crypto from 'expo-crypto';

import { supabase } from './supabase';
import type { ActivityEntry, AppData, InvitePreview, Invitation, PendingInvite } from './types';

const PAGE = 1000;

/** Lê todas as linhas de uma tabela (em páginas de 1000). */
async function fetchAll<T>(table: string, select = '*', order?: { column: string; ascending?: boolean }[]): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(select).range(from, from + PAGE - 1);
    for (const o of order ?? []) q = q.order(o.column, { ascending: o.ascending ?? true });
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function fetchAppData(): Promise<AppData> {
  const [groups, members, expenses, settlements, categories, profiles] = await Promise.all([
    fetchAll<AppData['groups'][number]>('groups', '*', [{ column: 'created_at' }]),
    fetchAll<AppData['members'][number]>('group_members', '*', [{ column: 'created_at' }, { column: 'id' }]),
    fetchAll<AppData['expenses'][number]>('expenses', '*, expense_shares(member_id, share_cents)', [
      { column: 'expense_date', ascending: false },
      { column: 'created_at', ascending: false },
      { column: 'id' },
    ]),
    fetchAll<AppData['settlements'][number]>('settlements', '*', [
      { column: 'settled_on', ascending: false },
      { column: 'created_at', ascending: false },
      { column: 'id' },
    ]),
    fetchAll<AppData['categories'][number]>('categories', '*', [{ column: 'sort_order' }, { column: 'name' }]),
    fetchAll<AppData['profiles'][number]>('profiles', 'id, display_name, avatar_url'),
  ]);
  return { groups, members, expenses, settlements, categories, profiles };
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export const api = {
  createGroup: (p: { name: string; description?: string; icon: string; color: string; participants: string[] }) =>
    rpc<string>('create_group', {
      p_name: p.name,
      p_description: p.description ?? null,
      p_icon: p.icon,
      p_color: p.color,
      p_participants: p.participants,
    }),
  updateGroup: (id: string, p: { name: string; description?: string | null; icon: string; color: string }) =>
    rpc<void>('update_group', { p_group_id: id, p_name: p.name, p_description: p.description ?? null, p_icon: p.icon, p_color: p.color }),
  setArchived: (id: string, archived: boolean) => rpc<void>('set_group_archived', { p_group_id: id, p_archived: archived }),
  deleteGroup: (id: string) => rpc<void>('delete_group', { p_group_id: id }),

  addMember: (groupId: string, name: string) => rpc<string>('add_member', { p_group_id: groupId, p_name: name }),
  updateMember: (memberId: string, name: string, role?: 'admin' | 'member') =>
    rpc<void>('update_member', { p_member_id: memberId, p_name: name, p_role: role ?? null }),
  removeMember: (memberId: string) => rpc<void>('remove_member', { p_member_id: memberId }),

  saveExpense: (p: {
    id?: string | null;
    groupId: string;
    description: string;
    amountCents: number;
    categoryId: string | null;
    date: string;
    paidBy: string;
    participants: string[];
    notes?: string | null;
    expectedVersion?: number | null;
  }) =>
    rpc<string>('save_expense', {
      p_expense_id: p.id ?? null,
      p_group_id: p.groupId,
      p_description: p.description,
      p_amount_cents: p.amountCents,
      p_category_id: p.categoryId,
      p_expense_date: p.date,
      p_paid_by: p.paidBy,
      p_participants: p.participants,
      p_notes: p.notes ?? null,
      p_expected_version: p.expectedVersion ?? null,
    }),
  deleteExpense: (id: string) => rpc<void>('delete_expense', { p_expense_id: id }),

  recordSettlement: (p: { groupId: string; from: string; to: string; amountCents: number; clientKey: string; note?: string }) =>
    rpc<string>('record_settlement', {
      p_group_id: p.groupId,
      p_from: p.from,
      p_to: p.to,
      p_amount_cents: p.amountCents,
      p_client_key: p.clientKey,
      p_settled_on: null,
      p_note: p.note ?? null,
    }),
  deleteSettlement: (id: string) => rpc<void>('delete_settlement', { p_settlement_id: id }),

  createInvite: (groupId: string, opts: { email?: string; memberId?: string } = {}) =>
    rpc<string>('create_invite', { p_group_id: groupId, p_email: opts.email ?? null, p_member_id: opts.memberId ?? null }),
  revokeInvite: (id: string) => rpc<void>('revoke_invite', { p_invite_id: id }),
  getInvite: (token: string) => rpc<InvitePreview | null>('get_invite', { p_token: token }),
  acceptInvite: (token: string, memberId?: string | null) =>
    rpc<string>('accept_invite', { p_token: token, p_member_id: memberId ?? null }),
  pendingInvites: () => rpc<PendingInvite[]>('my_pending_invites', {}),

  listInvites: async (groupId: string) => {
    const { data, error } = await supabase
      .from('invitations')
      .select('*')
      .eq('group_id', groupId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as Invitation[];
  },
  activity: async (groupId: string) => {
    const { data, error } = await supabase
      .from('activity_log')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as ActivityEntry[];
  },

  addCategory: async (groupId: string, name: string, icon: string, color: string) => {
    const { error } = await supabase.from('categories').insert({ group_id: groupId, name: name.trim(), icon, color });
    if (error) throw error;
  },
  deleteCategory: async (id: string) => {
    const { error } = await supabase.from('categories').delete().eq('id', id);
    if (error) throw error;
  },

  updateProfileName: async (userId: string, name: string) => {
    const { error } = await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', userId);
    if (error) throw error;
  },
};

export const newClientKey = () => Crypto.randomUUID();
