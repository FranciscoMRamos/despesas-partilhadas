import { tr, type Key } from '@/i18n';

/** Códigos da base de dados: a chave de tradução é "err." + código. */
const CODES = [
  'not_authenticated', 'not_a_member', 'not_admin', 'group_archived', 'invalid_amount', 'invalid_description',
  'no_participants', 'invalid_participants', 'invalid_payer', 'invalid_category', 'conflict', 'already_settled',
  'same_member', 'balance_not_zero', 'last_admin', 'member_without_account', 'invalid_invite', 'invalid_member', 'not_found',
] as const;

/** Mensagens (em inglês) do serviço de autenticação. */
const AUTH: Record<string, Key> = {
  'Invalid login credentials': 'err.credentials',
  'Email not confirmed': 'err.emailNotConfirmed',
  'User already registered': 'err.registered',
  'Password should be at least 6 characters.': 'err.password6',
};

export function errorMessage(err: unknown): string {
  const raw = (err as { message?: string })?.message ?? String(err ?? '');
  for (const c of CODES) if (raw.includes(c)) return tr(`err.${c}`);
  for (const [k, v] of Object.entries(AUTH)) if (raw.includes(k)) return tr(v);
  if (/network|fetch/i.test(raw)) return tr('err.network');
  if (/rate limit/i.test(raw)) return tr('err.rateLimit');
  return raw || tr('err.unknown');
}
