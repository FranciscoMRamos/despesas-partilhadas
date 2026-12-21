-- =====================================================================
-- Segurança (RLS) e funções de negócio
-- =====================================================================

-- ---------- funções auxiliares de permissão ----------
create or replace function public.is_group_member(p_group_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = (select auth.uid()) and m.removed_at is null
  );
$$;

create or replace function public.is_group_admin(p_group_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = (select auth.uid())
      and m.removed_at is null and m.role = 'admin'
  );
$$;

create or replace function public.shares_group_with(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = (select auth.uid()) and a.removed_at is null and b.user_id = p_user_id
  );
$$;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.categories enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;
alter table public.invitations enable row level security;
alter table public.activity_log enable row level security;

-- Ninguém anónimo acede a nada; utilizadores autenticados só leem
-- diretamente. As alterações passam pelas funções abaixo.
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;
-- exceções: categorias personalizadas e o próprio perfil
grant insert, update, delete on public.categories to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

create policy "perfil: ver o próprio e o de quem partilha contas" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.shares_group_with(id));
create policy "perfil: editar o próprio" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "contas: membros veem" on public.groups
  for select to authenticated using (public.is_group_member(id));

create policy "participantes: membros veem" on public.group_members
  for select to authenticated using (public.is_group_member(group_id));

create policy "categorias: ver pré-definidas e da conta" on public.categories
  for select to authenticated using (group_id is null or public.is_group_member(group_id));
create policy "categorias: membros criam na conta" on public.categories
  for insert to authenticated with check (group_id is not null and public.is_group_member(group_id));
create policy "categorias: membros editam na conta" on public.categories
  for update to authenticated using (group_id is not null and public.is_group_member(group_id))
  with check (group_id is not null and public.is_group_member(group_id));
create policy "categorias: membros apagam na conta" on public.categories
  for delete to authenticated using (group_id is not null and public.is_group_member(group_id));

create policy "despesas: membros veem" on public.expenses
  for select to authenticated using (public.is_group_member(group_id));

create policy "divisões: membros veem" on public.expense_shares
  for select to authenticated using (
    exists (select 1 from public.expenses e where e.id = expense_id and public.is_group_member(e.group_id))
  );

create policy "pagamentos: membros veem" on public.settlements
  for select to authenticated using (public.is_group_member(group_id));

create policy "convites: membros veem" on public.invitations
  for select to authenticated using (public.is_group_member(group_id));

create policy "histórico: membros veem" on public.activity_log
  for select to authenticated using (public.is_group_member(group_id));

-- ---------- updated_at automático ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger groups_touch before update on public.groups for each row execute function public.touch_updated_at();

-- ---------- perfil criado automaticamente no registo ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), 'Utilizador'), 60)
  );
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- registo de atividade ----------
create or replace function public.log_activity(p_group_id uuid, p_action text, p_entity text, p_entity_id uuid, p_details jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.activity_log (group_id, actor, action, entity, entity_id, details)
  values (p_group_id, (select auth.uid()), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;
revoke execute on function public.log_activity(uuid, text, text, uuid, jsonb) from public, anon, authenticated;

-- ---------- validações internas ----------
create or replace function public._require_member(p_group_id uuid, p_writable boolean default true)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_member uuid; v_archived timestamptz;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select m.id into v_member from public.group_members m
   where m.group_id = p_group_id and m.user_id = (select auth.uid()) and m.removed_at is null;
  if v_member is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  if p_writable then
    -- bloqueia a conta durante a transação: escritas na mesma conta
    -- ficam em fila, evitando inconsistências com vários utilizadores
    select g.archived_at into v_archived from public.groups g where g.id = p_group_id for update;
    if v_archived is not null then raise exception 'group_archived' using errcode = 'P0001'; end if;
  end if;
  return v_member;
end;
$$;
revoke execute on function public._require_member(uuid, boolean) from public, anon, authenticated;

-- =====================================================================
-- SALDOS
-- saldo = pago - parte_suportada + pagamentos_enviados - pagamentos_recebidos
-- positivo = tem a receber; negativo = tem a pagar. Soma da conta = 0.
-- =====================================================================
create or replace function public.group_balances(p_group_id uuid)
returns table (member_id uuid, paid_cents bigint, owed_cents bigint, sent_cents bigint, received_cents bigint, balance_cents bigint)
language sql stable security invoker set search_path = '' as $$
  with m as (select id from public.group_members where group_id = p_group_id),
  paid as (select paid_by as id, sum(amount_cents) s from public.expenses where group_id = p_group_id group by paid_by),
  owed as (select es.member_id as id, sum(es.share_cents) s from public.expense_shares es
             join public.expenses e on e.id = es.expense_id where e.group_id = p_group_id group by es.member_id),
  sent as (select from_member as id, sum(amount_cents) s from public.settlements where group_id = p_group_id group by from_member),
  recv as (select to_member as id, sum(amount_cents) s from public.settlements where group_id = p_group_id group by to_member)
  select m.id,
         coalesce(paid.s, 0)::bigint, coalesce(owed.s, 0)::bigint, coalesce(sent.s, 0)::bigint, coalesce(recv.s, 0)::bigint,
         (coalesce(paid.s, 0) - coalesce(owed.s, 0) + coalesce(sent.s, 0) - coalesce(recv.s, 0))::bigint
  from m
  left join paid on paid.id = m.id left join owed on owed.id = m.id
  left join sent on sent.id = m.id left join recv on recv.id = m.id;
$$;

-- =====================================================================
-- CONTAS
-- =====================================================================
create or replace function public.create_group(
  p_name text, p_description text default null, p_icon text default 'wallet',
  p_color text default '#4F7CAC', p_participants text[] default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_gid uuid; v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into public.groups (name, description, icon, color, created_by)
  values (trim(p_name), nullif(trim(coalesce(p_description, '')), ''), coalesce(p_icon, 'wallet'), coalesce(p_color, '#4F7CAC'), v_uid)
  returning id into v_gid;
  select coalesce(nullif(display_name, ''), 'Eu') into v_name from public.profiles where id = v_uid;
  insert into public.group_members (group_id, user_id, display_name, role)
  values (v_gid, v_uid, coalesce(v_name, 'Eu'), 'admin');
  insert into public.group_members (group_id, display_name)
  select v_gid, left(trim(n), 60) from unnest(coalesce(p_participants, '{}')) n where trim(n) <> '';
  perform public.log_activity(v_gid, 'create', 'group', v_gid, jsonb_build_object('name', trim(p_name)));
  return v_gid;
end;
$$;

create or replace function public.update_group(
  p_group_id uuid, p_name text, p_description text, p_icon text, p_color text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_member(p_group_id, false);
  if not public.is_group_admin(p_group_id) then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.groups set name = trim(p_name), description = nullif(trim(coalesce(p_description, '')), ''),
    icon = coalesce(p_icon, icon), color = coalesce(p_color, color)
  where id = p_group_id;
  perform public.log_activity(p_group_id, 'update', 'group', p_group_id, jsonb_build_object('name', trim(p_name)));
end;
$$;

create or replace function public.set_group_archived(p_group_id uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_member(p_group_id, false);
  if not public.is_group_admin(p_group_id) then raise exception 'not_admin' using errcode = '42501'; end if;
  update public.groups set archived_at = case when p_archived then now() else null end where id = p_group_id;
  perform public.log_activity(p_group_id, case when p_archived then 'archive' else 'unarchive' end, 'group', p_group_id, '{}');
end;
$$;

create or replace function public.delete_group(p_group_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_member(p_group_id, false);
  if not public.is_group_admin(p_group_id) then raise exception 'not_admin' using errcode = '42501'; end if;
  delete from public.groups where id = p_group_id;
end;
$$;

-- =====================================================================
-- PARTICIPANTES
-- =====================================================================
create or replace function public.add_member(p_group_id uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public._require_member(p_group_id, true);
  insert into public.group_members (group_id, display_name) values (p_group_id, left(trim(p_name), 60)) returning id into v_id;
  perform public.log_activity(p_group_id, 'create', 'member', v_id, jsonb_build_object('name', trim(p_name)));
  return v_id;
end;
$$;

create or replace function public.update_member(p_member_id uuid, p_name text, p_role text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_m public.group_members; v_admins int;
begin
  select * into v_m from public.group_members where id = p_member_id;
  if v_m.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require_member(v_m.group_id, true);
  if not (public.is_group_admin(v_m.group_id) or v_m.user_id = (select auth.uid())) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_role is not null and p_role <> v_m.role then
    if not public.is_group_admin(v_m.group_id) then raise exception 'not_admin' using errcode = '42501'; end if;
    if v_m.user_id is null then raise exception 'member_without_account' using errcode = 'P0001'; end if;
    if p_role = 'member' then
      select count(*) into v_admins from public.group_members
       where group_id = v_m.group_id and role = 'admin' and removed_at is null;
      if v_admins <= 1 then raise exception 'last_admin' using errcode = 'P0001'; end if;
    end if;
  end if;
  update public.group_members set display_name = left(trim(coalesce(p_name, display_name)), 60), role = coalesce(p_role, role)
   where id = p_member_id;
  perform public.log_activity(v_m.group_id, 'update', 'member', p_member_id, jsonb_build_object('name', trim(p_name)));
end;
$$;

-- Remove um participante. Só é possível com o saldo a zero (para não
-- perder dívidas). Se já tiver movimentos, fica no histórico como removido.
create or replace function public.remove_member(p_member_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_m public.group_members; v_balance bigint; v_used boolean; v_admins int;
begin
  select * into v_m from public.group_members where id = p_member_id and removed_at is null;
  if v_m.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require_member(v_m.group_id, true);
  if not (public.is_group_admin(v_m.group_id) or v_m.user_id = (select auth.uid())) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  select b.balance_cents into v_balance from public.group_balances(v_m.group_id) b where b.member_id = p_member_id;
  if coalesce(v_balance, 0) <> 0 then raise exception 'balance_not_zero' using errcode = 'P0001'; end if;
  if v_m.role = 'admin' then
    select count(*) into v_admins from public.group_members
     where group_id = v_m.group_id and role = 'admin' and removed_at is null;
    if v_admins <= 1 then raise exception 'last_admin' using errcode = 'P0001'; end if;
  end if;
  select exists (select 1 from public.expenses where paid_by = p_member_id)
      or exists (select 1 from public.expense_shares where member_id = p_member_id)
      or exists (select 1 from public.settlements where from_member = p_member_id or to_member = p_member_id)
    into v_used;
  if v_used then
    update public.group_members set removed_at = now() where id = p_member_id;
  else
    delete from public.group_members where id = p_member_id;
  end if;
  perform public.log_activity(v_m.group_id, 'delete', 'member', p_member_id, jsonb_build_object('name', v_m.display_name));
end;
$$;

-- =====================================================================
-- DESPESAS — divisão igualitária com gestão de cêntimos
-- Ex.: 10,00 € por 3 → 3,34 + 3,33 + 3,33. A soma é sempre exata.
-- Os cêntimos que sobram vão para participantes escolhidos de forma
-- determinística mas variável de despesa para despesa (justo a prazo).
-- =====================================================================
create or replace function public.save_expense(
  p_expense_id uuid, p_group_id uuid, p_description text, p_amount_cents bigint,
  p_category_id uuid, p_expense_date date, p_paid_by uuid, p_participants uuid[],
  p_notes text default null, p_expected_version int default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_n int; v_base bigint; v_rem bigint; v_old public.expenses; v_count int;
begin
  perform public._require_member(p_group_id, true);
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'invalid_description' using errcode = 'P0001'; end if;

  -- participantes: distintos, não vazios, ativos e desta conta
  select count(distinct x) into v_n from unnest(coalesce(p_participants, '{}')) x;
  if v_n = 0 then raise exception 'no_participants' using errcode = 'P0001'; end if;
  select count(*) into v_count from public.group_members
   where group_id = p_group_id and removed_at is null and id = any(p_participants);
  if v_count <> v_n then raise exception 'invalid_participants' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.group_members where id = p_paid_by and group_id = p_group_id and removed_at is null) then
    raise exception 'invalid_payer' using errcode = 'P0001';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.categories where id = p_category_id and (group_id is null or group_id = p_group_id)
  ) then raise exception 'invalid_category' using errcode = 'P0001'; end if;

  if p_expense_id is null then
    insert into public.expenses (group_id, description, amount_cents, category_id, expense_date, paid_by, notes, created_by)
    values (p_group_id, trim(p_description), p_amount_cents, p_category_id, coalesce(p_expense_date, current_date),
            p_paid_by, nullif(trim(coalesce(p_notes, '')), ''), (select auth.uid()))
    returning id into v_id;
  else
    select * into v_old from public.expenses where id = p_expense_id for update;
    if v_old.id is null or v_old.group_id <> p_group_id then raise exception 'not_found' using errcode = 'P0002'; end if;
    if p_expected_version is not null and v_old.version <> p_expected_version then
      raise exception 'conflict' using errcode = '40001';
    end if;
    update public.expenses set description = trim(p_description), amount_cents = p_amount_cents,
      category_id = p_category_id, expense_date = coalesce(p_expense_date, expense_date), paid_by = p_paid_by,
      notes = nullif(trim(coalesce(p_notes, '')), ''), version = version + 1, updated_at = now()
    where id = p_expense_id;
    delete from public.expense_shares where expense_id = p_expense_id;
    v_id := p_expense_id;
  end if;

  v_base := p_amount_cents / v_n;
  v_rem := p_amount_cents % v_n;
  insert into public.expense_shares (expense_id, member_id, share_cents)
  select v_id, p.member_id, v_base + case when p.rn <= v_rem then 1 else 0 end
  from (
    select x as member_id, row_number() over (order by md5(v_id::text || x::text)) rn
    from (select distinct x from unnest(p_participants) x) d
  ) p;

  perform public.log_activity(p_group_id, case when p_expense_id is null then 'create' else 'update' end, 'expense', v_id,
    jsonb_build_object('description', trim(p_description), 'amount_cents', p_amount_cents,
                       'previous_amount_cents', v_old.amount_cents, 'previous_description', v_old.description));
  return v_id;
end;
$$;

create or replace function public.delete_expense(p_expense_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_e public.expenses;
begin
  select * into v_e from public.expenses where id = p_expense_id;
  if v_e.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require_member(v_e.group_id, true);
  delete from public.expenses where id = p_expense_id;
  perform public.log_activity(v_e.group_id, 'delete', 'expense', p_expense_id,
    jsonb_build_object('description', v_e.description, 'amount_cents', v_e.amount_cents));
end;
$$;

-- =====================================================================
-- PAGAMENTOS (Acertar contas)
-- Proteções contra contabilizar a mesma transferência duas vezes:
--  1) client_key único (o mesmo toque nunca cria dois registos);
--  2) a conta é bloqueada e os saldos são verificados: só se aceita o
--     pagamento se quem paga ainda deve e quem recebe ainda tem a receber.
-- =====================================================================
create or replace function public.record_settlement(
  p_group_id uuid, p_from uuid, p_to uuid, p_amount_cents bigint,
  p_client_key uuid, p_settled_on date default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_from_bal bigint; v_to_bal bigint;
begin
  perform public._require_member(p_group_id, true);
  select id into v_id from public.settlements where client_key = p_client_key;
  if v_id is not null then return v_id; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if p_from = p_to then raise exception 'same_member' using errcode = 'P0001'; end if;
  if (select count(*) from public.group_members where group_id = p_group_id and id in (p_from, p_to)) <> 2 then
    raise exception 'invalid_participants' using errcode = 'P0001';
  end if;
  select balance_cents into v_from_bal from public.group_balances(p_group_id) where member_id = p_from;
  select balance_cents into v_to_bal from public.group_balances(p_group_id) where member_id = p_to;
  if v_from_bal >= 0 or v_to_bal <= 0 or p_amount_cents > least(-v_from_bal, v_to_bal) then
    raise exception 'already_settled' using errcode = 'P0001';
  end if;
  insert into public.settlements (group_id, from_member, to_member, amount_cents, settled_on, note, client_key, created_by)
  values (p_group_id, p_from, p_to, p_amount_cents, coalesce(p_settled_on, current_date),
          nullif(trim(coalesce(p_note, '')), ''), p_client_key, (select auth.uid()))
  returning id into v_id;
  perform public.log_activity(p_group_id, 'create', 'settlement', v_id,
    jsonb_build_object('from', p_from, 'to', p_to, 'amount_cents', p_amount_cents));
  return v_id;
end;
$$;

create or replace function public.delete_settlement(p_settlement_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_s public.settlements;
begin
  select * into v_s from public.settlements where id = p_settlement_id;
  if v_s.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require_member(v_s.group_id, true);
  delete from public.settlements where id = p_settlement_id;
  perform public.log_activity(v_s.group_id, 'delete', 'settlement', p_settlement_id,
    jsonb_build_object('from', v_s.from_member, 'to', v_s.to_member, 'amount_cents', v_s.amount_cents));
end;
$$;

-- =====================================================================
-- CONVITES
-- =====================================================================
create or replace function public.create_invite(p_group_id uuid, p_email text default null, p_member_id uuid default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  perform public._require_member(p_group_id, true);
  if p_member_id is not null and not exists (
    select 1 from public.group_members where id = p_member_id and group_id = p_group_id and user_id is null and removed_at is null
  ) then raise exception 'invalid_member' using errcode = 'P0001'; end if;
  insert into public.invitations (group_id, email, member_id, single_use, created_by)
  values (p_group_id, nullif(lower(trim(coalesce(p_email, ''))), ''), p_member_id,
          (p_email is not null and trim(p_email) <> '') or p_member_id is not null, (select auth.uid()))
  returning token into v_token;
  perform public.log_activity(p_group_id, 'create', 'invite', null, jsonb_build_object('email', nullif(lower(trim(coalesce(p_email, ''))), '')));
  return v_token;
end;
$$;

create or replace function public.revoke_invite(p_invite_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_gid uuid;
begin
  select group_id into v_gid from public.invitations where id = p_invite_id;
  if v_gid is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public._require_member(v_gid, false);
  update public.invitations set revoked_at = now() where id = p_invite_id;
end;
$$;

-- Pré-visualização de um convite (quem ainda não é membro precisa de ver o nome da conta)
create or replace function public.get_invite(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_inv public.invitations; v_res jsonb;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_inv from public.invitations
   where token = p_token and revoked_at is null and expires_at > now()
     and not (single_use and accepted_at is not null);
  if v_inv.id is null then return null; end if;
  select jsonb_build_object(
    'group_id', g.id, 'group_name', g.name, 'group_icon', g.icon, 'group_color', g.color,
    'invited_by', (select display_name from public.profiles where id = v_inv.created_by),
    'member_id', v_inv.member_id,
    'already_member', public.is_group_member(g.id),
    'placeholders', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name) order by m.created_at)
       from public.group_members m where m.group_id = g.id and m.user_id is null and m.removed_at is null
         and (v_inv.member_id is null or m.id = v_inv.member_id)), '[]'::jsonb)
  ) into v_res
  from public.groups g where g.id = v_inv.group_id;
  return v_res;
end;
$$;

create or replace function public.accept_invite(p_token text, p_member_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_inv public.invitations; v_target uuid; v_name text;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_inv from public.invitations
   where token = p_token and revoked_at is null and expires_at > now()
     and not (single_use and accepted_at is not null)
   for update;
  if v_inv.id is null then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  perform 1 from public.groups where id = v_inv.group_id for update;

  -- já é (ou foi) membro desta conta?
  select id into v_target from public.group_members where group_id = v_inv.group_id and user_id = v_uid;
  if v_target is not null then
    update public.group_members set removed_at = null where id = v_target;
    return v_inv.group_id;
  end if;

  v_target := coalesce(v_inv.member_id, p_member_id);
  if v_target is not null then
    update public.group_members set user_id = v_uid
     where id = v_target and group_id = v_inv.group_id and user_id is null and removed_at is null;
    if not found then raise exception 'invalid_member' using errcode = 'P0001'; end if;
  else
    select coalesce(nullif(display_name, ''), 'Novo participante') into v_name from public.profiles where id = v_uid;
    insert into public.group_members (group_id, user_id, display_name) values (v_inv.group_id, v_uid, coalesce(v_name, 'Novo participante'))
    returning id into v_target;
  end if;

  update public.invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
  perform public.log_activity(v_inv.group_id, 'join', 'member', v_target, '{}');
  return v_inv.group_id;
end;
$$;

-- Convites por email pendentes para o utilizador autenticado
create or replace function public.my_pending_invites()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'token', i.token, 'group_name', g.name, 'group_icon', g.icon, 'group_color', g.color,
    'invited_by', (select display_name from public.profiles where id = i.created_by)
  ) order by i.created_at desc), '[]'::jsonb)
  from public.invitations i join public.groups g on g.id = i.group_id
  where i.email = lower((select auth.jwt()) ->> 'email')
    and i.revoked_at is null and i.accepted_at is null and i.expires_at > now()
    and not exists (select 1 from public.group_members m where m.group_id = i.group_id and m.user_id = (select auth.uid()) and m.removed_at is null);
$$;

-- ---------- permissões de execução ----------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'is_group_member','is_group_admin','shares_group_with','group_balances','create_group','update_group',
      'set_group_archived','delete_group','add_member','update_member','remove_member','save_expense',
      'delete_expense','record_settlement','delete_settlement','create_invite','revoke_invite','get_invite',
      'accept_invite','my_pending_invites')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- ---------- sincronização em tempo real ----------
alter publication supabase_realtime add table
  public.groups, public.group_members, public.expenses, public.expense_shares,
  public.settlements, public.categories, public.invitations;

-- ---------- categorias pré-definidas ----------
insert into public.categories (group_id, name, icon, color, sort_order) values
  (null, 'Alimentação',        'fast-food',          '#E0915A', 10),
  (null, 'Supermercado',       'cart',               '#5BA67D', 20),
  (null, 'Habitação',          'home',               '#6B8BC3', 30),
  (null, 'Água e eletricidade','flash',              '#E3B341', 40),
  (null, 'Internet',           'wifi',               '#5AA6C8', 50),
  (null, 'Transportes',        'bus',                '#8E7CC3', 60),
  (null, 'Combustível',        'car',                '#C46F6F', 70),
  (null, 'Restaurantes',       'restaurant',         '#D97A9B', 80),
  (null, 'Lazer',              'game-controller',    '#4FB3A9', 90),
  (null, 'Viagens',            'airplane',           '#5E8FD6', 100),
  (null, 'Saúde',              'medkit',             '#D9645A', 110),
  (null, 'Prendas',            'gift',               '#B57BC4', 120),
  (null, 'Outros',             'ellipsis-horizontal','#8A94A6', 130);
