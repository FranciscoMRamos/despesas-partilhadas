-- =====================================================================
-- Despesas Partilhadas — esquema inicial
-- Todos os valores monetários são guardados em CÊNTIMOS (bigint) para
-- evitar erros de arredondamento com números decimais.
-- As escritas (despesas, pagamentos, participantes, convites) passam
-- obrigatoriamente por funções (RPC) que validam permissões e mantêm a
-- consistência em transação. As tabelas só permitem leitura direta.
-- =====================================================================

-- ---------- PERFIS ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- CONTAS (grupos) ----------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text check (char_length(description) <= 500),
  icon text not null default 'wallet',
  color text not null default '#4F7CAC',
  currency text not null default 'EUR',
  created_by uuid references auth.users(id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- PARTICIPANTES ----------
-- user_id pode ser nulo: participante ainda sem conta (ex.: "Avó"),
-- que mais tarde pode ser "reclamado" através de um convite.
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 60),
  role text not null default 'member' check (role in ('admin', 'member')),
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (group_id, user_id)
);
create index group_members_group_idx on public.group_members(group_id);
create index group_members_user_idx on public.group_members(user_id);

-- ---------- CATEGORIAS ----------
-- group_id nulo = categoria pré-definida (comum a todos)
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  icon text not null default 'pricetag',
  color text not null default '#64748B',
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);
create index categories_group_idx on public.categories(group_id);

-- ---------- DESPESAS ----------
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  description text not null check (char_length(trim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 10000000000),
  currency text not null default 'EUR',
  category_id uuid references public.categories(id) on delete set null,
  expense_date date not null default current_date,
  paid_by uuid not null references public.group_members(id),
  -- preparado para o futuro (percentagens, pesos...). v1: apenas 'equal'
  split_method text not null default 'equal' check (split_method in ('equal')),
  notes text check (char_length(notes) <= 1000),
  created_by uuid references auth.users(id) on delete set null,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_group_date_idx on public.expenses(group_id, expense_date desc);
create index expenses_paid_by_idx on public.expenses(paid_by);
create index expenses_category_idx on public.expenses(category_id);

create table public.expense_shares (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.group_members(id),
  share_cents bigint not null check (share_cents >= 0),
  primary key (expense_id, member_id)
);
create index expense_shares_member_idx on public.expense_shares(member_id);

-- ---------- PAGAMENTOS / LIQUIDAÇÕES ----------
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  from_member uuid not null references public.group_members(id),
  to_member uuid not null references public.group_members(id),
  amount_cents bigint not null check (amount_cents > 0),
  settled_on date not null default current_date,
  note text check (char_length(note) <= 300),
  -- chave de idempotência enviada pela app: impede registar o mesmo
  -- pagamento duas vezes (duplo toque, rede lenta, etc.)
  client_key uuid unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_member <> to_member)
);
create index settlements_group_idx on public.settlements(group_id, settled_on desc);
create index settlements_from_idx on public.settlements(from_member);
create index settlements_to_idx on public.settlements(to_member);

-- ---------- CONVITES ----------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  email text check (email is null or position('@' in email) > 1),
  member_id uuid references public.group_members(id) on delete cascade,
  single_use boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz
);
create index invitations_group_idx on public.invitations(group_id);
create index invitations_email_idx on public.invitations(lower(email));

-- ---------- HISTÓRICO DE ALTERAÇÕES ----------
create table public.activity_log (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups(id) on delete cascade,
  actor uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_log_group_idx on public.activity_log(group_id, created_at desc);
