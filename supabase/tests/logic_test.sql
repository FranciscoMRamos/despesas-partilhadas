-- Testes da lógica da base de dados. Anula tudo no fim (não deixa dados).
do $$
declare
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid();
  g uuid; mj uuid; ma uuid; mp uuid; mm uuid; e3 uuid; tok text; s1 uuid; s2 uuid; k uuid := gen_random_uuid();
  r record; tot bigint; ok boolean; msg text := '';
begin
  insert into auth.users (id, email, raw_user_meta_data, aud, role) values
    (u1, 'joao@test.local', '{"display_name":"João"}', 'authenticated', 'authenticated'),
    (u2, 'ana@test.local', '{"display_name":"Ana"}', 'authenticated', 'authenticated'),
    (u3, 'intruso@test.local', '{"display_name":"Intruso"}', 'authenticated', 'authenticated');

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'email', 'joao@test.local', 'role','authenticated')::text, true);
  set local role authenticated;
  g := public.create_group('Casa', null, 'home', null, array['Pedro','Maria']);
  select id into mj from public.group_members where group_id = g and user_id = u1;
  select id into mp from public.group_members where group_id = g and display_name = 'Pedro';
  select id into mm from public.group_members where group_id = g and display_name = 'Maria';
  tok := public.create_invite(g, 'ana@test.local', null);

  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'email', 'ana@test.local', 'role','authenticated')::text, true);
  if jsonb_array_length(public.my_pending_invites()) <> 1 then raise exception 'FAIL pending invites'; end if;
  perform public.accept_invite(tok, null);
  select id into ma from public.group_members where group_id = g and user_id = u2;
  if ma is null then raise exception 'FAIL ana não entrou'; end if;

  -- Exemplo obrigatório
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'email', 'joao@test.local', 'role','authenticated')::text, true);
  perform public.save_expense(null, g, 'Compras', 10000, null, current_date, mj, array[mj,ma,mp,mm]);
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'email', 'ana@test.local', 'role','authenticated')::text, true);
  perform public.save_expense(null, g, 'Jantar', 10000, null, current_date, ma, array[mj,ma,mp,mm]);
  for r in select * from public.group_balances(g) loop
    if (r.member_id in (mj, ma) and r.balance_cents <> 5000) or (r.member_id in (mp, mm) and r.balance_cents <> -5000) then
      raise exception 'FAIL saldo % = %', r.member_id, r.balance_cents; end if;
  end loop;
  msg := msg || 'exemplo João/Ana OK; ';

  e3 := public.save_expense(null, g, 'Táxi', 1000, null, current_date, mp, array[mj,ma,mp]);
  select sum(share_cents), bool_and(share_cents in (333,334)) into tot, ok from public.expense_shares where expense_id = e3;
  if tot <> 1000 or not ok then raise exception 'FAIL arredondamento %', tot; end if;
  select sum(balance_cents) into tot from public.group_balances(g);
  if tot <> 0 then raise exception 'FAIL soma saldos %', tot; end if;
  msg := msg || 'arredondamento OK; ';

  perform public.save_expense(e3, g, 'Táxi', 1, null, current_date, mp, array[mj,ma,mp]);
  select sum(share_cents) into tot from public.expense_shares where expense_id = e3;
  if tot <> 1 then raise exception 'FAIL 1 cêntimo'; end if;
  perform public.delete_expense(e3);
  msg := msg || 'editar/eliminar OK; ';

  s1 := public.record_settlement(g, mp, mj, 5000, k);
  s2 := public.record_settlement(g, mp, mj, 5000, k);
  if s1 <> s2 then raise exception 'FAIL idempotência'; end if;
  begin
    perform public.record_settlement(g, mp, mj, 5000, gen_random_uuid());
    raise exception 'FAIL pagamento duplicado aceite';
  exception when others then
    if sqlerrm <> 'already_settled' then raise; end if;
  end;
  msg := msg || 'pagamentos sem duplicação OK; ';

  perform set_config('request.jwt.claims', json_build_object('sub', u3, 'email', 'intruso@test.local', 'role','authenticated')::text, true);
  if exists (select 1 from public.groups where id = g) or exists (select 1 from public.expenses where group_id = g) then raise exception 'FAIL RLS leitura'; end if;
  begin
    perform public.save_expense(null, g, 'Hack', 100, null, current_date, mj, array[mj]);
    raise exception 'FAIL RLS escrita';
  exception when others then
    if sqlerrm <> 'not_a_member' then raise; end if;
  end;
  msg := msg || 'RLS OK; ';

  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'email', 'joao@test.local', 'role','authenticated')::text, true);
  begin
    perform public.remove_member(mm);
    raise exception 'FAIL removeu com saldo';
  exception when others then
    if sqlerrm <> 'balance_not_zero' then raise; end if;
  end;
  msg := msg || 'remoção protegida OK; ';

  reset role;
  raise exception 'TESTES_OK: %', msg;
end $$;
