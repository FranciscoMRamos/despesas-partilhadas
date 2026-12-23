import { computeBalances, minimizeTransfers, type Transfer } from './settle';
import type { AppData, Category, Expense, Group, Member, Settlement } from './types';

export interface GroupView {
  group: Group;
  members: Member[]; // todos (inclui removidos, para o histórico)
  activeMembers: Member[];
  memberById: Map<string, Member>;
  me: Member | undefined;
  isAdmin: boolean;
  expenses: Expense[];
  settlements: Settlement[];
  categories: Category[];
  totalCents: number;
  balances: Map<string, number>;
  transfers: Transfer[];
}

export function buildGroupView(data: AppData, groupId: string, userId: string | undefined): GroupView | null {
  const group = data.groups.find((g) => g.id === groupId);
  if (!group) return null;
  const members = data.members.filter((m) => m.group_id === groupId);
  const activeMembers = members.filter((m) => !m.removed_at);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const me = activeMembers.find((m) => m.user_id === userId);
  const expenses = data.expenses.filter((e) => e.group_id === groupId);
  const settlements = data.settlements.filter((s) => s.group_id === groupId);
  const categories = data.categories.filter((c) => c.group_id === null || c.group_id === groupId);
  const balances = computeBalances(
    members.map((m) => m.id),
    expenses.map((e) => ({
      amountCents: e.amount_cents,
      paidBy: e.paid_by,
      shares: e.expense_shares.map((s) => ({ memberId: s.member_id, shareCents: s.share_cents })),
    })),
    settlements.map((s) => ({ from: s.from_member, to: s.to_member, amountCents: s.amount_cents })),
  );
  let transfers: Transfer[] = [];
  try {
    transfers = minimizeTransfers(balances);
  } catch {
    transfers = [];
  }
  return {
    group,
    members,
    activeMembers,
    memberById,
    me,
    isAdmin: me?.role === 'admin',
    expenses,
    settlements,
    categories,
    totalCents: expenses.reduce((s, e) => s + e.amount_cents, 0),
    balances,
    transfers,
  };
}

/** Identificador de "pessoa" entre contas: o utilizador (se tiver conta) ou o participante. */
export function personKey(m: Member): string {
  return m.user_id ? `u:${m.user_id}` : `m:${m.id}`;
}

export function myShareOf(e: Expense, myMemberIds: Set<string>): number {
  return e.expense_shares.filter((s) => myMemberIds.has(s.member_id)).reduce((a, s) => a + s.share_cents, 0);
}

export function categoryMap(data: AppData) {
  return new Map(data.categories.map((c) => [c.id, c]));
}

/** O nome mostrado é a tradução de 'cat.none'. */
export const FALLBACK_CATEGORY: Category = {
  id: 'none',
  group_id: null,
  name: 'Sem categoria',
  icon: 'pricetag',
  color: '#8A94A6',
  sort_order: 999,
};
