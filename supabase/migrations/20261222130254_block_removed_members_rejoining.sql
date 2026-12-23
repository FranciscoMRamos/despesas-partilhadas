-- Quem for removido de uma conta não pode voltar a entrar com um convite antigo.
-- (Já aplicada na base de dados real em 22/12/2026.)
create or replace function public.remove_member(p_member_id uuid)
 returns void language plpgsql security definer set search_path to ''
as $function$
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
  -- quem tinha conta pode ter guardado links: anular todos os convites ativos do grupo
  if v_m.user_id is not null then
    update public.invitations set revoked_at = now()
     where group_id = v_m.group_id and revoked_at is null;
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
$function$;

create or replace function public.accept_invite(p_token text, p_member_id uuid default null::uuid)
 returns uuid language plpgsql security definer set search_path to ''
as $function$
declare v_uid uuid := (select auth.uid()); v_inv public.invitations; v_target uuid; v_name text; v_removed timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into v_inv from public.invitations
   where token = p_token and revoked_at is null and expires_at > now()
     and not (single_use and accepted_at is not null)
   for update;
  if v_inv.id is null then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
  perform 1 from public.groups where id = v_inv.group_id for update;
  select id, removed_at into v_target, v_removed from public.group_members where group_id = v_inv.group_id and user_id = v_uid;
  if v_target is not null then
    if v_removed is not null then
      -- só um convite criado depois da remoção permite voltar, e sempre como membro normal
      if v_inv.created_at <= v_removed then raise exception 'invalid_invite' using errcode = 'P0001'; end if;
      update public.group_members set removed_at = null, role = 'member' where id = v_target;
      update public.invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
      perform public.log_activity(v_inv.group_id, 'join', 'member', v_target, '{}');
    end if;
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
$function$;
