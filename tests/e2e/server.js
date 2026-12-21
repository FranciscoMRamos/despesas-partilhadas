// Mini "Supabase" local para testes E2E: Postgres (PGlite) + subconjunto de Auth e PostgREST.
// Executa as MESMAS migrações (tabelas, RLS, funções) que a base de dados real.
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const { PGlite } = require('@electric-sql/pglite');

const MIG_DIR = process.argv[2];
const PORT = 54321;
const db = new PGlite();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function makeSession(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email: user.email, role: 'authenticated', aud: 'authenticated', exp })}.sig`;
  return { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: `r.${user.id}`, user };
}
const claimsFrom = (req) => {
  const h = req.headers.authorization || '';
  const t = h.replace(/^Bearer /, '');
  const parts = t.split('.');
  if (parts.length !== 3) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    return p.role === 'authenticated' ? p : null;
  } catch { return null; }
};
const userObj = (r) => ({
  id: r.id, aud: 'authenticated', role: 'authenticated', email: r.email,
  email_confirmed_at: r.created_at, user_metadata: r.raw_user_meta_data || {}, app_metadata: { provider: 'email' },
  created_at: r.created_at, updated_at: r.created_at,
});
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad ident ' + s); return s; };
const hash = (p) => crypto.createHash('sha256').update(p).digest('hex');

async function asUser(claims, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || {})]);
    await tx.exec(claims ? 'set local role authenticated' : 'set local role anon');
    return fn(tx);
  });
}

function literal(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) return q(`{${v.map((x) => `"${String(x).replace(/"/g, '\\"')}"`).join(',')}}`);
  if (typeof v === 'object') return q(JSON.stringify(v));
  return q(v);
}

function filters(params) {
  const where = [];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) continue;
    const [op, ...rest] = v.split('.');
    const val = rest.join('.');
    if (op === 'eq') where.push(`${ident(k)} = ${q(val)}`);
    else if (op === 'is') where.push(`${ident(k)} is ${val === 'null' ? 'null' : val}`);
    else if (op === 'in') where.push(`${ident(k)} in (${val.replace(/[()]/g, '').split(',').map(q).join(',')})`);
    else throw new Error('filter ' + op);
  }
  return where.length ? ' where ' + where.join(' and ') : '';
}

async function rest(req, res, url, body, claims) {
  const table = ident(url.pathname.split('/')[3]);
  const p = url.searchParams;
  if (req.method === 'GET') {
    const sel = (p.get('select') || '*').replace(/\s/g, '');
    let cols = 't.*';
    if (sel !== '*') {
      const embed = sel.match(/^\*,expense_shares\(([^)]*)\)$/);
      if (embed) {
        const f = embed[1].split(',').map(ident);
        cols = `t.*, (select coalesce(json_agg(json_build_object(${f.map((c) => `'${c}', s.${c}`).join(',')})), '[]'::json) from public.expense_shares s where s.expense_id = t.id) as expense_shares`;
      } else cols = sel.split(',').map((c) => `t.${ident(c)}`).join(',');
    }
    const order = p.get('order') ? ' order by ' + p.get('order').split(',').map((o) => { const [c, d] = o.split('.'); return `${ident(c)} ${d === 'desc' ? 'desc' : 'asc'}`; }).join(',') : '';
    const lim = p.get('limit') ? ` limit ${Number(p.get('limit'))}` : '';
    const off = p.get('offset') ? ` offset ${Number(p.get('offset'))}` : '';
    const sql = `select coalesce(json_agg(x), '[]'::json) as r from (select ${cols} from public.${table} t${filters(p)}${order}${lim}${off}) x`;
    const r = await asUser(claims, (tx) => tx.query(sql));
    return send(res, 200, r.rows[0].r);
  }
  if (req.method === 'POST') {
    const rows = Array.isArray(body) ? body : [body];
    const keys = Object.keys(rows[0]).map(ident);
    const sql = `insert into public.${table} (${keys.join(',')}) values ${rows.map((r) => `(${keys.map((k) => literal(r[k])).join(',')})`).join(',')}`;
    await asUser(claims, (tx) => tx.exec(sql));
    return send(res, 201, null);
  }
  if (req.method === 'PATCH') {
    const sets = Object.entries(body).map(([k, v]) => `${ident(k)} = ${literal(v)}`).join(',');
    await asUser(claims, (tx) => tx.exec(`update public.${table} set ${sets}${filters(p)}`));
    return send(res, 204, null);
  }
  if (req.method === 'DELETE') {
    await asUser(claims, (tx) => tx.exec(`delete from public.${table}${filters(p)}`));
    return send(res, 204, null);
  }
}

async function rpc(res, fn, args, claims) {
  ident(fn);
  const info = await db.query(`select t.typname from pg_proc p join pg_type t on t.oid = p.prorettype join pg_namespace n on n.oid = p.pronamespace where n.nspname='public' and p.proname = $1`, [fn]);
  const rt = info.rows[0]?.typname;
  const named = Object.entries(args || {}).map(([k, v]) => `${ident(k)} => ${literal(v)}`).join(', ');
  const r = await asUser(claims, (tx) => tx.query(`select (public.${fn}(${named}))::text as r`));
  const v = r.rows[0].r;
  if (rt === 'void') return send(res, 200, null);
  if (rt === 'jsonb' || rt === 'json') return send(res, 200, v === null ? null : JSON.parse(v));
  return send(res, 200, v);
}

function send(res, status, obj) {
  res.writeHead(status, { 'content-type': 'application/json', ...cors });
  res.end(obj === null && status === 204 ? '' : JSON.stringify(obj));
}
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  'access-control-expose-headers': 'content-range',
};

async function auth(req, res, url, body) {
  const path = url.pathname.replace('/auth/v1/', '');
  if (path === 'signup') {
    const id = crypto.randomUUID();
    await db.query(`insert into auth.users (id, email, raw_user_meta_data, encrypted_password) values ($1, lower($2), $3, $4)`, [id, body.email, JSON.stringify(body.data || {}), hash(body.password)]);
    const u = (await db.query('select * from auth.users where id=$1', [id])).rows[0];
    return send(res, 200, makeSession(userObj(u)));
  }
  if (path === 'token') {
    const gt = url.searchParams.get('grant_type');
    let u;
    if (gt === 'password') u = (await db.query('select * from auth.users where email=lower($1) and encrypted_password=$2', [body.email, hash(body.password)])).rows[0];
    else if (gt === 'refresh_token') u = (await db.query('select * from auth.users where id=$1', [String(body.refresh_token).slice(2)])).rows[0];
    if (!u) return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials', code: 'invalid_credentials' });
    return send(res, 200, makeSession(userObj(u)));
  }
  const c = claimsFrom(req);
  if (path === 'user') {
    if (!c) return send(res, 401, { msg: 'no auth' });
    if (req.method === 'PUT' && body.password) await db.query('update auth.users set encrypted_password=$2 where id=$1', [c.sub, hash(body.password)]);
    const u = (await db.query('select * from auth.users where id=$1', [c.sub])).rows[0];
    return send(res, 200, userObj(u));
  }
  if (path === 'logout') return send(res, 204, null);
  if (path === 'recover') return send(res, 200, {});
  return send(res, 404, { msg: 'not found ' + path });
}

async function main() {
  await db.exec(`
    create role authenticated nologin; create role anon nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', aud text, role text, encrypted_password text, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    grant usage on schema public, auth to authenticated, anon;
    grant execute on all functions in schema auth to authenticated, anon;
  `);
  for (const f of fs.readdirSync(MIG_DIR).sort()) {
    let sql = fs.readFileSync(`${MIG_DIR}/${f}`, 'utf8');
    sql = sql.replace(/alter publication supabase_realtime add table[\s\S]*?;/, '');
    await db.exec(sql);
    console.log('migração aplicada:', f);
  }
  http
    .createServer(async (req, res) => {
      if (req.method === 'OPTIONS') return send(res, 204, null);
      let raw = '';
      for await (const ch of req) raw += ch;
      const body = raw ? JSON.parse(raw) : {};
      const url = new URL(req.url, 'http://x');
      try {
        if (url.pathname.startsWith('/auth/v1/')) return await auth(req, res, url, body);
        if (url.pathname.startsWith('/rest/v1/rpc/')) return await rpc(res, url.pathname.split('/')[4], body, claimsFrom(req));
        if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url, body, claimsFrom(req));
        send(res, 404, { message: 'not found' });
      } catch (e) {
        console.log('ERRO', req.method, url.pathname, e.message);
        send(res, 400, { message: e.message, code: e.code || 'P0001', details: null, hint: null });
      }
    })
    .listen(PORT, '127.0.0.1', () => console.log('mock supabase em', PORT));
}
main().catch((e) => { console.error(e); process.exit(1); });
