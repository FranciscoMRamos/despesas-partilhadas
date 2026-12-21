export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  currency: string;
  created_by: string | null;
  archived_at: string | null;
  created_at: string;
}

export interface Member {
  id: string;
  group_id: string;
  user_id: string | null;
  display_name: string;
  role: 'admin' | 'member';
  removed_at: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  group_id: string | null;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
}

export interface Share {
  member_id: string;
  share_cents: number;
}

export interface Expense {
  id: string;
  group_id: string;
  description: string;
  amount_cents: number;
  category_id: string | null;
  expense_date: string;
  paid_by: string;
  notes: string | null;
  created_by: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  expense_shares: Share[];
}

export interface Settlement {
  id: string;
  group_id: string;
  from_member: string;
  to_member: string;
  amount_cents: number;
  settled_on: string;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Invitation {
  id: string;
  group_id: string;
  token: string;
  email: string | null;
  member_id: string | null;
  single_use: boolean;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

export interface ActivityEntry {
  id: number;
  group_id: string;
  actor: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PendingInvite {
  token: string;
  group_name: string;
  group_icon: string;
  group_color: string;
  invited_by: string | null;
}

export interface InvitePreview {
  group_id: string;
  group_name: string;
  group_icon: string;
  group_color: string;
  invited_by: string | null;
  member_id: string | null;
  already_member: boolean;
  placeholders: { id: string; name: string }[];
}

/** Todos os dados do utilizador, carregados de uma vez e sincronizados em tempo real. */
export interface AppData {
  groups: Group[];
  members: Member[];
  expenses: Expense[];
  settlements: Settlement[];
  categories: Category[];
  profiles: Profile[];
}
